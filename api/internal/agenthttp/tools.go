package agenthttp

import (
	"context"
	"errors"
	"log/slog"

	"github.com/thinhduyng/ai-travel-planner/api/internal/groups"
	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
	"github.com/thinhduyng/ai-travel-planner/api/internal/planvalidation"
	"github.com/thinhduyng/ai-travel-planner/api/internal/spending"
	"github.com/thinhduyng/ai-travel-planner/api/internal/weather"
)

var (
	// ErrUnknownParticipant indicates a runner-supplied alias was not assigned to a group member.
	ErrUnknownParticipant = errors.New("unknown participant alias")
	// ErrToolUnavailable indicates a trusted tool could not complete its lookup.
	ErrToolUnavailable = errors.New("tool unavailable")
)

type scopedTools struct {
	profiles      ProfileReader
	catalog       Catalog
	matrix        Matrix
	validator     Validator
	weather       WeatherProvider
	calculateCost CostCalculator
	group         groups.Group
	aliases       map[string]string
	reverse       map[string]string
	pinned        []string
	removed       []string
}

func (t *scopedTools) accountID(alias string) (string, error) {
	accountID, ok := t.aliases[alias]
	if !ok {
		return "", ErrUnknownParticipant
	}
	return accountID, nil
}

func (t *scopedTools) GetProfile(ctx context.Context, alias string) (Profile, error) {
	accountID, err := t.accountID(alias)
	if err != nil {
		return Profile{}, err
	}
	profile, err := t.profiles.Get(ctx, accountID)
	if err != nil {
		slog.ErrorContext(ctx, "agent profile lookup failed", "error", err)
		return Profile{}, ErrToolUnavailable
	}
	interests := append([]string(nil), profile.Interests...)
	if interests == nil {
		interests = []string{}
	}
	return Profile{Interests: interests}, nil
}

func (t *scopedTools) SearchPlaces(_ context.Context, filter places.Filter) ([]places.Place, error) {
	return t.catalog.Candidates(filter), nil
}

func (t *scopedTools) GetMenu(_ context.Context, placeID string) ([]places.MenuItem, error) {
	if _, ok := t.catalog.Place(placeID); !ok {
		return nil, ErrToolUnavailable
	}
	items, ok := t.catalog.Menu(placeID)
	if !ok {
		return []places.MenuItem{}, nil
	}
	return items, nil
}

func (t *scopedTools) GetTravelTime(_ context.Context, from, to string) (TravelTime, error) {
	minutes, distance, ok := t.matrix.Lookup(from, to)
	if !ok {
		return TravelTime{}, ErrToolUnavailable
	}
	return TravelTime{Minutes: minutes, DistanceM: distance}, nil
}

func (t *scopedTools) GetWeather(ctx context.Context, placeID string) (weather.Forecast, error) {
	if _, ok := t.catalog.Place(placeID); !ok || t.weather == nil {
		return weather.Forecast{}, ErrToolUnavailable
	}
	forecast, err := t.weather(ctx, placeID)
	if err != nil {
		slog.ErrorContext(ctx, "agent weather lookup failed", "error", err)
		return weather.Forecast{}, ErrToolUnavailable
	}
	return forecast, nil
}

func (t *scopedTools) ComputeCost(_ context.Context, stops []Stop) (CostResult, error) {
	converted, err := t.convertStops(stops)
	if err != nil {
		return CostResult{}, err
	}
	members := make(map[string]*int64, len(t.group.Members))
	for id := range t.group.Members {
		members[id] = nil
	}
	selections := make([]spending.Selection, 0)
	for _, stop := range converted {
		for _, selection := range stop.Selections {
			selections = append(selections, spending.Selection{
				MemberID: selection.MemberID,
				PlaceID:  stop.PlaceID,
				ItemID:   selection.ItemID,
				Quantity: selection.Quantity,
			})
		}
	}
	if t.calculateCost == nil {
		return CostResult{}, ErrToolUnavailable
	}
	result, err := t.calculateCost(members, selections)
	if err != nil {
		return CostResult{}, ErrToolUnavailable
	}
	memberVND := make(map[string]int64, len(result.MemberVND))
	for accountID, total := range result.MemberVND {
		alias, ok := t.reverse[accountID]
		if !ok {
			return CostResult{}, ErrToolUnavailable
		}
		memberVND[alias] = total
	}
	return CostResult{MemberVND: memberVND, TotalVND: result.TotalVND}, nil
}

func (t *scopedTools) ValidatePlan(ctx context.Context, stops []Stop) (planvalidation.Result, error) {
	converted, err := t.convertStops(stops)
	if err != nil {
		return planvalidation.Result{}, err
	}
	result := t.validator.Validate(ctx, t.group, converted, t.pinned, t.removed)
	memberVND := make(map[string]int64, len(result.MemberVND))
	for accountID, total := range result.MemberVND {
		alias, ok := t.reverse[accountID]
		if !ok {
			return planvalidation.Result{}, ErrToolUnavailable
		}
		memberVND[alias] = total
	}
	for i := range result.Violations {
		if result.Violations[i].MemberID == "" {
			continue
		}
		alias, ok := t.reverse[result.Violations[i].MemberID]
		if !ok {
			return planvalidation.Result{}, ErrToolUnavailable
		}
		result.Violations[i].MemberID = alias
	}
	result.MemberVND = memberVND
	return result, nil
}

func (t *scopedTools) convertStops(stops []Stop) ([]planvalidation.Stop, error) {
	if len(stops) > 100 {
		return nil, ErrToolUnavailable
	}
	converted := make([]planvalidation.Stop, len(stops))
	for i, stop := range stops {
		converted[i] = planvalidation.Stop{
			PlaceID: stop.PlaceID,
			Start:   stop.Start,
			End:     stop.End,
		}
		converted[i].Selections = make([]planvalidation.Selection, len(stop.Selections))
		for j, selection := range stop.Selections {
			accountID, err := t.accountID(selection.ParticipantAlias)
			if err != nil {
				return nil, err
			}
			converted[i].Selections[j] = planvalidation.Selection{
				MemberID: accountID,
				ItemID:   selection.ItemID,
				Quantity: selection.Quantity,
			}
		}
	}
	return converted, nil
}
