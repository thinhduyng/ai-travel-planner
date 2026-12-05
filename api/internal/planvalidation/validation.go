// Package planvalidation validates the final schedule using server-owned data.
package planvalidation

import (
	"context"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/groups"
	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
	"github.com/thinhduyng/ai-travel-planner/api/internal/spending"
	"github.com/thinhduyng/ai-travel-planner/api/internal/weather"
)

// Selection assigns a catalog item to a group member, never a client price.
type Selection struct {
	MemberID string `json:"member_id"`
	ItemID   string `json:"item_id"`
	Quantity int64  `json:"quantity"`
}

// Stop is a user-editable visit.
type Stop struct {
	PlaceID    string      `json:"place_id"`
	Start      time.Time   `json:"start"`
	End        time.Time   `json:"end"`
	Selections []Selection `json:"selections"`
}

// Violation identifies a failed rule; -1 denotes a plan-wide violation.
type Violation struct {
	Rule      string `json:"rule"`
	StopIndex int    `json:"stop_index"`
	MemberID  string `json:"member_id,omitempty"`
}

// Result contains trusted totals and non-null violations.
type Result struct {
	MemberVND  map[string]int64 `json:"member_vnd"`
	TotalVND   int64            `json:"total_vnd"`
	Violations []Violation      `json:"violations"`
}

// Service shares the same validation boundary between Save and agent tools.
// Weather must obtain server-owned forecasts, never request-supplied weather.
type Service struct {
	Catalog *places.Catalog
	Matrix  *places.TravelMatrix
	Weather func(context.Context, string) (weather.Forecast, error)
	Now     func() time.Time
}

// ValidCandidate checks candidate identity against the trusted catalog.
func (s *Service) ValidCandidate(id string) bool {
	if s == nil || s.Catalog == nil {
		return false
	}
	_, ok := s.Catalog.Place(id)
	return ok
}

// Validate checks the complete edited plan, membership, caps and confirmations.
func (s *Service) Validate(ctx context.Context, group groups.Group, stops []Stop, pinned, removed []string) Result {
	result := Result{MemberVND: map[string]int64{}, Violations: []Violation{}}
	add := func(rule string, index int, member string) {
		result.Violations = append(result.Violations, Violation{rule, index, member})
	}
	if s == nil || s.Catalog == nil || len(stops) == 0 || len(stops) > 100 || len(group.Members) == 0 {
		add("schema", -1, "")
		return result
	}
	now := time.Now()
	if s.Now != nil {
		now = s.Now()
	}
	visits := make([]places.ScheduleStop, 0, len(stops))
	selections := []spending.Selection{}
	present := map[string]bool{}
	excluded := map[string]bool{}
	for _, id := range removed {
		excluded[id] = true
	}
	for i, stop := range stops {
		present[stop.PlaceID] = true
		if excluded[stop.PlaceID] {
			add("removed", i, "")
		}
		// Bound duration before the opening-hours validator iterates calendar days.
		if stop.Start.IsZero() || !stop.End.After(stop.Start) || stop.End.Sub(stop.Start) > 24*time.Hour || stop.Start.Before(now) || stop.Start.After(now.AddDate(1, 0, 0)) {
			add("schema", i, "")
			return result
		}
		if len(stop.Selections) == 0 || len(stop.Selections) > 1000 {
			add("spending", i, "")
		}
		visits = append(visits, places.ScheduleStop{PlaceID: stop.PlaceID, Start: stop.Start, End: stop.End})
		selected, admitted := map[string]bool{}, map[string]bool{}
		for _, item := range stop.Selections {
			selections = append(selections, spending.Selection{MemberID: item.MemberID, PlaceID: stop.PlaceID, ItemID: item.ItemID, Quantity: item.Quantity})
			if item.Quantity > 0 {
				selected[item.MemberID] = true
				if entry, ok := s.Catalog.Item(stop.PlaceID, item.ItemID); ok && entry.Kind == "ticket" {
					admitted[item.MemberID] = true
				}
			}
		}
		if place, ok := s.Catalog.Place(stop.PlaceID); ok {
			if place.TicketPriceVND == nil || *place.TicketPriceVND < 0 {
				add("price_data", i, "")
			}
			for member := range group.Members {
				if !selected[member] {
					add("member_selection", i, member)
				}
				if place.TicketPriceVND != nil && *place.TicketPriceVND > 0 && !admitted[member] {
					add("admission", i, member)
				}
			}
			switch place.IndoorOutdoor {
			case "indoor":
			case "outdoor", "mixed":
				if s.Weather == nil {
					add("forecast", i, "")
					continue
				}
				forecast, err := s.Weather(ctx, stop.PlaceID)
				if err != nil || forecast.AsOf.After(now) || now.Sub(forecast.AsOf) > 24*time.Hour {
					add("forecast", i, "")
					continue
				}
				if rule := weather.Check(weather.Stop{Outdoor: true, Start: stop.Start, End: stop.End}, forecast); rule != "" {
					add(rule, i, "")
				}
			default:
				add("weather_data", i, "")
			}
		}
	}
	for _, id := range pinned {
		if !present[id] {
			add("pinned", -1, "")
		}
	}
	for _, v := range places.CheckSchedule(s.Catalog, s.Matrix, visits) {
		add(v.Rule, v.StopIndex, "")
	}
	// The rubric limits each member to the lowest personal cap, not the group
	// total to that cap. Calculate trusted costs without the provisional cap policy.
	members := make(map[string]*int64, len(group.Members))
	var lowest *int64
	for member, limit := range group.Members {
		members[member] = nil
		if limit != nil {
			if *limit < 0 {
				add("personal_cap", -1, member)
			}
			if lowest == nil || *limit < *lowest {
				value := *limit
				lowest = &value
			}
		}
	}
	costs, err := spending.Calculate(s.Catalog, nil, members, selections)
	if err != nil {
		add("spending", -1, "")
		return result
	}
	result.MemberVND = costs.MemberVND
	result.TotalVND = costs.TotalVND
	if group.CapVND < 0 || costs.TotalVND > group.CapVND {
		add("group_cap", -1, "")
	}
	for member, total := range costs.MemberVND {
		if lowest != nil && total > *lowest {
			add("personal_cap", -1, member)
		}
	}
	return result
}
