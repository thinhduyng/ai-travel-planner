package agentrunner

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/agenthttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
	"github.com/thinhduyng/ai-travel-planner/api/internal/planvalidation"
	"github.com/thinhduyng/ai-travel-planner/api/internal/weather"
)

type fakeModel struct {
	scoreFn   func(context.Context, CandidatePrompt) (CandidateOutput, Usage, error)
	proposeFn func(context.Context, SchedulePrompt) (ScheduleOutput, Usage, error)
	repairFn  func(context.Context, RepairPrompt) (ScheduleOutput, Usage, error)

	scoreCalls   int
	proposeCalls int
	repairCalls  int
	lastCand     CandidatePrompt
	lastSched    SchedulePrompt
}

func (f *fakeModel) ScoreCandidates(ctx context.Context, p CandidatePrompt) (CandidateOutput, Usage, error) {
	f.scoreCalls++
	f.lastCand = p
	if f.scoreFn != nil {
		return f.scoreFn(ctx, p)
	}
	scores := make([]CandidateScore, 0, len(p.Places))
	for i, pl := range p.Places {
		scores = append(scores, CandidateScore{PlaceID: pl.ID, Score: float64(10 - (i % 5)), Reason: "matches interests"})
	}
	return CandidateOutput{Candidates: scores}, Usage{PromptTokens: 100, CandidatesTokens: 40}, nil
}

func (f *fakeModel) ProposeSchedule(ctx context.Context, p SchedulePrompt) (ScheduleOutput, Usage, error) {
	f.proposeCalls++
	f.lastSched = p
	if f.proposeFn != nil {
		return f.proposeFn(ctx, p)
	}
	return ScheduleOutput{}, Usage{}, errors.New("not configured")
}

func (f *fakeModel) RepairSchedule(ctx context.Context, p RepairPrompt) (ScheduleOutput, Usage, error) {
	f.repairCalls++
	if f.repairFn != nil {
		return f.repairFn(ctx, p)
	}
	return ScheduleOutput{}, Usage{}, errors.New("not configured")
}

type fakeTools struct {
	places     []places.Place
	menus      map[string][]places.MenuItem
	travelMin  int
	forecast   weather.Forecast
	validateFn func([]agenthttp.Stop) planvalidation.Result
	calls      int
}

func (t *fakeTools) GetProfile(_ context.Context, _ string) (agenthttp.Profile, error) {
	t.calls++
	return agenthttp.Profile{Interests: []string{"coffee", "history"}}, nil
}

func (t *fakeTools) SearchPlaces(_ context.Context, _ places.Filter) ([]places.Place, error) {
	t.calls++
	return append([]places.Place(nil), t.places...), nil
}

func (t *fakeTools) GetMenu(_ context.Context, placeID string) ([]places.MenuItem, error) {
	t.calls++
	return append([]places.MenuItem(nil), t.menus[placeID]...), nil
}

func (t *fakeTools) GetTravelTime(_ context.Context, _, _ string) (agenthttp.TravelTime, error) {
	t.calls++
	return agenthttp.TravelTime{Minutes: t.travelMin, DistanceM: 3000}, nil
}

func (t *fakeTools) GetWeather(_ context.Context, _ string) (weather.Forecast, error) {
	t.calls++
	return t.forecast, nil
}

func (t *fakeTools) ComputeCost(_ context.Context, stops []agenthttp.Stop) (agenthttp.CostResult, error) {
	t.calls++
	member := map[string]int64{}
	var total int64
	for _, s := range stops {
		for _, sel := range s.Selections {
			price := int64(50000)
			for _, it := range t.menus[s.PlaceID] {
				if it.ItemID == sel.ItemID && it.PriceVND != nil {
					price = int64(*it.PriceVND)
				}
			}
			member[sel.ParticipantAlias] += price * sel.Quantity
			total += price * sel.Quantity
		}
	}
	return agenthttp.CostResult{MemberVND: member, TotalVND: total}, nil
}

func (t *fakeTools) ValidatePlan(_ context.Context, stops []agenthttp.Stop) (planvalidation.Result, error) {
	t.calls++
	if t.validateFn != nil {
		return t.validateFn(stops), nil
	}
	return planvalidation.Result{MemberVND: map[string]int64{"traveler-a": 50000}, TotalVND: 50000, Violations: []planvalidation.Violation{}}, nil
}

func sampleTools() *fakeTools {
	zero := 0
	price := 50000
	hours := map[string][][2]string{
		"mon": {{"08:00", "21:00"}},
		"tue": {{"08:00", "21:00"}},
		"wed": {{"08:00", "21:00"}},
		"thu": {{"08:00", "21:00"}},
		"fri": {{"08:00", "21:00"}},
		"sat": {{"08:00", "21:00"}},
		"sun": {{"08:00", "21:00"}},
	}
	list := make([]places.Place, 0, 10)
	menus := make(map[string][]places.MenuItem, 10)
	for i := 1; i <= 10; i++ {
		id := "p0" + string(rune('0'+i))
		if i == 10 {
			id = "p10"
		}
		list = append(list, places.Place{
			ID:                 id,
			Name:               "Place " + id,
			Category:           "cafe",
			District:           "District 1",
			IndoorOutdoor:      "indoor",
			TicketPriceVND:     &zero,
			PriceLevel:         1,
			TypicalDurationMin: 60,
			OpeningHours:       hours,
			Interests:          []string{"coffee"},
		})
		menus[id] = []places.MenuItem{{ItemID: id + "-1", PlaceID: id, Name: "Coffee", Kind: "drink", PriceVND: &price}}
	}
	return &fakeTools{places: list, menus: menus, travelMin: 10}
}

func sampleRun() agenthttp.ScheduleRun {
	capVND := int64(300000)
	return agenthttp.ScheduleRun{
		Trip: agenthttp.TripRequest{
			Dates:        []string{"2026-12-14"},
			DailyStart:   "08:00",
			DailyEnd:     "18:00",
			StartPlaceID: "p01",
		},
		Group: agenthttp.GroupContext{
			CapVND:       600000,
			Participants: []agenthttp.Participant{{Alias: "traveler-a", CapVND: &capVND}},
		},
		Candidates: []string{"p01", "p02", "p03", "p04", "p05", "p06", "p07", "p08"},
	}
}

func TestLimitRepairRounds(t *testing.T) {
	tools := sampleTools()
	tools.validateFn = func([]agenthttp.Stop) planvalidation.Result {
		return planvalidation.Result{
			MemberVND:  map[string]int64{"traveler-a": 400000},
			TotalVND:   400000,
			Violations: []planvalidation.Violation{{Rule: "personal_cap", StopIndex: -1, MemberID: "traveler-a"}},
		}
	}
	badSchedule := ScheduleOutput{Stops: []ProposedStop{{
		Date: "2026-12-14", PlaceID: "p01", Start: "09:00", End: "10:00",
		Selections: []ProposedSelection{{ParticipantAlias: "traveler-a", ItemID: "p01-1", Quantity: 1}},
	}}}
	model := &fakeModel{
		proposeFn: func(context.Context, SchedulePrompt) (ScheduleOutput, Usage, error) {
			return badSchedule, Usage{PromptTokens: 50, CandidatesTokens: 20}, nil
		},
		repairFn: func(context.Context, RepairPrompt) (ScheduleOutput, Usage, error) {
			return badSchedule, Usage{PromptTokens: 60, CandidatesTokens: 20}, nil
		},
	}

	runner := New(model)
	outcome, meta, err := runner.GenerateScheduleWithMeta(context.Background(), sampleRun(), tools)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if model.repairCalls != DefaultMaxRepairRounds {
		t.Fatalf("repairCalls = %d, want %d", model.repairCalls, DefaultMaxRepairRounds)
	}
	if meta.LimitHit != "repair_rounds" {
		t.Fatalf("LimitHit = %q, want repair_rounds", meta.LimitHit)
	}
	if outcome.Warning == "" {
		t.Fatal("expected non-empty warning when repair limit reached")
	}
	if len(outcome.Stops) == 0 {
		t.Fatal("expected best available draft stops on repair limit")
	}
}

func TestLimitToolCalls(t *testing.T) {
	tools := sampleTools()
	tools.validateFn = func([]agenthttp.Stop) planvalidation.Result {
		return planvalidation.Result{
			MemberVND:  map[string]int64{"traveler-a": 400000},
			TotalVND:   400000,
			Violations: []planvalidation.Violation{{Rule: "personal_cap", StopIndex: -1, MemberID: "traveler-a"}},
		}
	}
	sched := ScheduleOutput{Stops: []ProposedStop{{
		Date: "2026-12-14", PlaceID: "p01", Start: "09:00", End: "10:00",
		Selections: []ProposedSelection{{ParticipantAlias: "traveler-a", ItemID: "p01-1", Quantity: 1}},
	}}}
	model := &fakeModel{
		proposeFn: func(context.Context, SchedulePrompt) (ScheduleOutput, Usage, error) { return sched, Usage{}, nil },
		repairFn:  func(context.Context, RepairPrompt) (ScheduleOutput, Usage, error) { return sched, Usage{}, nil },
	}

	// Enforce a strict cap of 12 tool calls even if repair rounds were set higher.
	runner := New(model, WithLimits(Limits{MaxRepairRounds: 10, MaxToolCalls: 12, MaxDuration: 90 * time.Second}))
	res, err := runner.PlanRequest(context.Background(), agenthttp.CandidateRun{
		Trip:  sampleRun().Trip,
		Group: sampleRun().Group,
	}, tools)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.Meta.ToolCalls > 12 || tools.calls > 12 {
		t.Fatalf("exceeded tool call limit: meta=%d actual=%d", res.Meta.ToolCalls, tools.calls)
	}
	if res.Meta.LimitHit != "tool_calls" {
		t.Fatalf("LimitHit = %q, want tool_calls", res.Meta.LimitHit)
	}
	if res.Meta.Warning == "" {
		t.Fatal("expected non-empty warning when tool call limit reached")
	}
	if len(res.Stops) == 0 {
		t.Fatal("expected best available draft on tool limit")
	}
	if len(res.Meta.ToolLog) != res.Meta.ToolCalls {
		t.Fatalf("tool log length %d != toolCalls %d", len(res.Meta.ToolLog), res.Meta.ToolCalls)
	}
}

func TestLimitDuration90s(t *testing.T) {
	tools := sampleTools()
	current := time.Date(2026, 12, 14, 8, 0, 0, 0, time.UTC)
	clock := func() time.Time { return current }

	model := &fakeModel{
		proposeFn: func(context.Context, SchedulePrompt) (ScheduleOutput, Usage, error) {
			// Advance past 90 seconds during the model call.
			current = current.Add(91 * time.Second)
			return ScheduleOutput{Stops: []ProposedStop{{
				Date: "2026-12-14", PlaceID: "p01", Start: "09:00", End: "10:00",
				Selections: []ProposedSelection{{ParticipantAlias: "traveler-a", ItemID: "p01-1", Quantity: 1}},
			}}}, Usage{}, nil
		},
	}

	runner := New(model, WithClock(clock))
	outcome, meta, err := runner.GenerateScheduleWithMeta(context.Background(), sampleRun(), tools)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if meta.LimitHit != "time_limit" {
		t.Fatalf("LimitHit = %q, want time_limit", meta.LimitHit)
	}
	if outcome.Warning == "" {
		t.Fatal("expected non-empty warning when 90s limit reached")
	}
	if len(outcome.Stops) == 0 {
		t.Fatal("expected best available draft when 90s limit reached")
	}
}

func TestTransientModelErrorUsesDeterministicFallback(t *testing.T) {
	tools := sampleTools()
	model := &fakeModel{
		proposeFn: func(context.Context, SchedulePrompt) (ScheduleOutput, Usage, error) {
			return ScheduleOutput{}, Usage{}, errors.New("model request failed with status 429 (RESOURCE_EXHAUSTED)")
		},
	}

	run := sampleRun()
	outcome, err := New(model).PlanRequest(context.Background(), agenthttp.CandidateRun{
		Trip:  run.Trip,
		Group: run.Group,
	}, tools)
	if err != nil {
		t.Fatalf("transient provider error should use fallback, got %v", err)
	}
	if len(outcome.Stops) == 0 {
		t.Fatal("expected deterministic fallback stops")
	}
	if model.proposeCalls != 1 || model.repairCalls != 0 {
		t.Fatalf("unexpected model calls: propose=%d repair=%d", model.proposeCalls, model.repairCalls)
	}
}

func TestCheckTripRulesChecksTravelBetweenStops(t *testing.T) {
	day := time.Date(2026, 12, 20, 0, 0, 0, 0, vietnamLoc)
	stops := []agenthttp.Stop{
		{PlaceID: "p005", Start: day.Add(10*time.Hour + 10*time.Minute), End: day.Add(11*time.Hour + 20*time.Minute)},
		{PlaceID: "p081", Start: day.Add(11*time.Hour + 33*time.Minute), End: day.Add(12*time.Hour + 33*time.Minute)},
	}
	violations := checkTripRules(stops, agenthttp.TripRequest{
		Dates:        []string{"2026-12-20"},
		DailyStart:   "10:00",
		DailyEnd:     "19:00",
		StartPlaceID: "p079",
	}, map[[2]string]int{
		{"p079", "p005"}: 10,
		{"p005", "p081"}: 14,
	})
	if len(violations) != 1 || !strings.Contains(violations[0], "travel_time") {
		t.Fatalf("violations = %v, want one inter-stop travel violation", violations)
	}
}

func TestModelOutputSchemaRejectedBeforeValidator(t *testing.T) {
	tools := sampleTools()
	validatorCalled := false
	tools.validateFn = func([]agenthttp.Stop) planvalidation.Result {
		validatorCalled = true
		return planvalidation.Result{}
	}
	model := &fakeModel{
		proposeFn: func(context.Context, SchedulePrompt) (ScheduleOutput, Usage, error) {
			return ScheduleOutput{Stops: []ProposedStop{{
				Date: "2026-12-14", PlaceID: "p01", Start: "9am", End: "10:00",
				Selections: []ProposedSelection{{ParticipantAlias: "traveler-a", ItemID: "p01-1", Quantity: 0}},
			}}}, Usage{}, nil
		},
		repairFn: func(context.Context, RepairPrompt) (ScheduleOutput, Usage, error) {
			return ScheduleOutput{Stops: []ProposedStop{{
				Date: "2026-12-14", PlaceID: "p01", Start: "10:00", End: "09:00",
				Selections: []ProposedSelection{{ParticipantAlias: "traveler-a", ItemID: "p01-1", Quantity: 1}},
			}}}, Usage{}, nil
		},
	}

	runner := New(model)
	outcome, meta, err := runner.GenerateScheduleWithMeta(context.Background(), sampleRun(), tools)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if validatorCalled {
		t.Fatal("backend validator should never be called on schema-invalid model output")
	}
	if meta.LimitHit != "repair_rounds" || outcome.Warning == "" {
		t.Fatalf("expected repair limit warning, got hit=%q warn=%q", meta.LimitHit, outcome.Warning)
	}
}

func TestRepairSucceedsWithinTwoRounds(t *testing.T) {
	tools := sampleTools()
	attempt := 0
	tools.validateFn = func([]agenthttp.Stop) planvalidation.Result {
		attempt++
		if attempt == 1 {
			return planvalidation.Result{
				MemberVND:  map[string]int64{"traveler-a": 400000},
				TotalVND:   400000,
				Violations: []planvalidation.Violation{{Rule: "personal_cap", StopIndex: 0, MemberID: "traveler-a"}},
			}
		}
		return planvalidation.Result{
			MemberVND:  map[string]int64{"traveler-a": 50000},
			TotalVND:   50000,
			Violations: []planvalidation.Violation{},
		}
	}
	good := ScheduleOutput{Stops: []ProposedStop{{
		Date: "2026-12-14", PlaceID: "p01", Start: "09:00", End: "10:00",
		Selections: []ProposedSelection{{ParticipantAlias: "traveler-a", ItemID: "p01-1", Quantity: 1}},
	}}}
	model := &fakeModel{
		proposeFn: func(context.Context, SchedulePrompt) (ScheduleOutput, Usage, error) { return good, Usage{}, nil },
		repairFn:  func(context.Context, RepairPrompt) (ScheduleOutput, Usage, error) { return good, Usage{}, nil },
	}

	runner := New(model)
	outcome, meta, err := runner.GenerateScheduleWithMeta(context.Background(), sampleRun(), tools)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if meta.RepairRounds != 1 || meta.Warning != "" || meta.LimitHit != "" {
		t.Fatalf("unexpected meta after successful repair: %+v", meta)
	}
	if len(outcome.Stops) != 1 {
		t.Fatalf("stops = %d, want 1", len(outcome.Stops))
	}
}

func TestPromptsContainNoPIIAndHonorPins(t *testing.T) {
	tools := sampleTools()
	model := &fakeModel{
		proposeFn: func(_ context.Context, p SchedulePrompt) (ScheduleOutput, Usage, error) {
			return ScheduleOutput{Stops: []ProposedStop{{
				Date: "2026-12-14", PlaceID: p.Pinned[0], Start: "09:00", End: "10:00",
				Selections: []ProposedSelection{{ParticipantAlias: "traveler-a", ItemID: p.Pinned[0] + "-1", Quantity: 1}},
			}}}, Usage{}, nil
		},
	}
	run := sampleRun()
	run.Pinned = []string{"p02"}
	run.Removed = []string{"p03"}

	runner := New(model)
	outcome, _, err := runner.GenerateScheduleWithMeta(context.Background(), run, tools)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	raw, _ := json.Marshal(model.lastSched)
	payload := string(raw)
	for _, forbidden := range []string{"@student", "account-", "alice@"} {
		if strings.Contains(payload, forbidden) {
			t.Fatalf("prompt leaked forbidden PII substring %q", forbidden)
		}
	}
	if len(outcome.Stops) != 1 || outcome.Stops[0].PlaceID != "p02" {
		t.Fatalf("pinned place not honored: %+v", outcome.Stops)
	}
	if len(model.lastSched.Holidays) != 0 {
		t.Fatalf("non-holiday schedule unexpectedly included holidays: %+v", model.lastSched.Holidays)
	}
}

func TestSchedulePromptIncludesTrustedHoliday(t *testing.T) {
	tools := sampleTools()
	model := &fakeModel{
		proposeFn: func(_ context.Context, _ SchedulePrompt) (ScheduleOutput, Usage, error) {
			return ScheduleOutput{Stops: []ProposedStop{{
				Date: "2026-01-01", PlaceID: "p01", Start: "09:00", End: "10:00",
				Selections: []ProposedSelection{{ParticipantAlias: "traveler-a", ItemID: "p01-1", Quantity: 1}},
			}}}, Usage{}, nil
		},
	}
	run := sampleRun()
	run.Trip.Dates = []string{"2026-01-01"}
	_, _, err := New(model).GenerateScheduleWithMeta(context.Background(), run, tools)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(model.lastSched.Holidays) != 1 || model.lastSched.Holidays[0].Date != "2026-01-01" {
		t.Fatalf("trusted holiday missing from schedule prompt: %+v", model.lastSched.Holidays)
	}
}
