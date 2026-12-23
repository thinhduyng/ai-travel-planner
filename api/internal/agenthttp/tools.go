package agenthttp

import (
	"context"
	"errors"
	"log/slog"
	"sync"
	"time"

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
	mu            sync.Mutex
	steps         []ToolStep
}

func (t *scopedTools) recordStep(name string, duration time.Duration, valid bool) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.steps = append(t.steps, ToolStep{
		Name:           name,
		Duration:       duration,
		StructureValid: valid,
	})
}

func (t *scopedTools) Steps() []ToolStep {
	t.mu.Lock()
	defer t.mu.Unlock()
	out := make([]ToolStep, len(t.steps))
	copy(out, t.steps)
	return out
}

func (t *scopedTools) accountID(alias string) (string, error) {
	accountID, ok := t.aliases[alias]
	if !ok {
		return "", ErrUnknownParticipant
	}
	return accountID, nil
}

func (t *scopedTools) GetProfile(ctx context.Context, alias string) (_ Profile, err error) {
	started := time.Now()
	defer func() { t.recordStep("get_profile", time.Since(started), !errors.Is(err, ErrUnknownParticipant)) }()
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
	started := time.Now()
	res := t.catalog.Candidates(filter)
	t.recordStep("search_places", time.Since(started), true)
	return res, nil
}

func (t *scopedTools) GetMenu(_ context.Context, placeID string) (_ []places.MenuItem, err error) {
	started := time.Now()
	defer func() { t.recordStep("get_menu", time.Since(started), err == nil) }()
	if _, ok := t.catalog.Place(placeID); !ok {
		return nil, ErrToolUnavailable
	}
	items, ok := t.catalog.Menu(placeID)
	if !ok {
		return []places.MenuItem{}, nil
	}
	return items, nil
}

func (t *scopedTools) GetTravelTime(_ context.Context, from, to string) (_ TravelTime, err error) {
	started := time.Now()
	defer func() { t.recordStep("get_travel_time", time.Since(started), err == nil) }()
	minutes, distance, ok := t.matrix.Lookup(from, to)
	if !ok {
		return TravelTime{}, ErrToolUnavailable
	}
	return TravelTime{Minutes: minutes, DistanceM: distance}, nil
}

func (t *scopedTools) GetWeather(ctx context.Context, placeID string) (_ weather.Forecast, err error) {
	started := time.Now()
	defer func() { t.recordStep("get_weather", time.Since(started), err == nil) }()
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

func (t *scopedTools) ComputeCost(_ context.Context, stops []Stop) (_ CostResult, err error) {
	started := time.Now()
	defer func() { t.recordStep("compute_cost", time.Since(started), !errors.Is(err, ErrUnknownParticipant)) }()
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

func (t *scopedTools) ValidatePlan(ctx context.Context, stops []Stop) (_ planvalidation.Result, err error) {
	started := time.Now()
	defer func() { t.recordStep("validate_plan", time.Since(started), !errors.Is(err, ErrUnknownParticipant)) }()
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
