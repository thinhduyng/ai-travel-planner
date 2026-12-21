package agentrunner

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/agenthttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/holidays"
	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
	"github.com/thinhduyng/ai-travel-planner/api/internal/planvalidation"
	"github.com/thinhduyng/ai-travel-planner/api/internal/weather"
)

const (
	warningRepairLimit = "Repair limit reached (2 rounds); review highlighted issues before saving."
	warningToolLimit   = "Tool call limit reached (12 calls); review this draft before saving."
	warningTimeLimit   = "Time limit reached (90s); review this draft before saving."
)

var vietnamLoc = time.FixedZone("ICT", 7*60*60)

// Meta reports execution metrics, warnings, and actual tool calls for one run.
type Meta struct {
	Warning      string
	LimitHit     string
	ToolCalls    int
	RepairRounds int
	Elapsed      time.Duration
	Usage        Usage
	ToolLog      []ToolCallRecord
}

// EvalStop is the stop format used in eval.mjs tool logs and plans.jsonl.
type EvalStop struct {
	Date  string     `json:"date"`
	Place string     `json:"place"`
	Start string     `json:"start"`
	End   string     `json:"end"`
	Items []EvalItem `json:"items"`
}

// EvalItem is one item choice in eval.mjs format.
type EvalItem struct {
	Item string   `json:"item"`
	Qty  int64    `json:"qty,omitempty"`
	For  []string `json:"for,omitempty"`
}

// EvalOutcome contains the full single-pass result for CLI evaluation.
type EvalOutcome struct {
	Stops     []agenthttp.Stop
	EvalStops []EvalStop
	MemberVND map[string]int64
	TotalVND  int64
	Meta      Meta
}

// Option configures a Runner.
type Option func(*Runner)

// WithLimits overrides default execution limits (used in tests).
func WithLimits(limits Limits) Option {
	return func(r *Runner) { r.limits = limits.normalized() }
}

// WithClock overrides time.Now (used in deterministic offline tests).
func WithClock(now func() time.Time) Option {
	return func(r *Runner) {
		if now != nil {
			r.now = now
		}
	}
}

// Runner orchestrates the seven trusted tools and calls a Model within hard limits.
type Runner struct {
	model  Model
	limits Limits
	now    func() time.Time
}

// New constructs a bounded agent runner backed by model.
func New(model Model, opts ...Option) *Runner {
	r := &Runner{
		model:  model,
		limits: DefaultLimits(),
		now:    time.Now,
	}
	for _, opt := range opts {
		if opt != nil {
			opt(r)
		}
	}
	return r
}

// ProposeCandidates implements agenthttp.Runner.
func (r *Runner) ProposeCandidates(ctx context.Context, run agenthttp.CandidateRun, tools agenthttp.Tools) ([]string, error) {
	outcome, _, err := r.ProposeCandidatesWithMeta(ctx, run, tools)
	return outcome.Candidates, err
}

// ProposeCandidatesDetailed implements agenthttp.DetailedRunner.
func (r *Runner) ProposeCandidatesDetailed(ctx context.Context, run agenthttp.CandidateRun, tools agenthttp.Tools) (agenthttp.CandidateOutcome, error) {
	outcome, _, err := r.ProposeCandidatesWithMeta(ctx, run, tools)
	return outcome, err
}

// ProposeCandidatesObserved implements agenthttp.ObservedRunner.
func (r *Runner) ProposeCandidatesObserved(ctx context.Context, run agenthttp.CandidateRun, tools agenthttp.Tools) (agenthttp.CandidateOutcome, agenthttp.RunMeta, error) {
	outcome, meta, err := r.ProposeCandidatesWithMeta(ctx, run, tools)
	return outcome, r.toRunMeta(meta), err
}

// ProposeCandidatesWithMeta generates 8-12 eligible candidates and returns run metadata.
func (r *Runner) ProposeCandidatesWithMeta(ctx context.Context, run agenthttp.CandidateRun, tools agenthttp.Tools) (agenthttp.CandidateOutcome, Meta, error) {
	if r == nil || r.model == nil || tools == nil {
		return agenthttp.CandidateOutcome{}, Meta{}, errors.New("runner or tools unavailable")
	}
	stageLimits := r.limits
	if stageLimits.MaxToolCalls > 3 {
		// Reserve at least 9 of the 12 tool calls for Stage 2 scheduling.
		stageLimits.MaxToolCalls = 3
	}
	budget := NewBudget(stageLimits, r.now)
	dctx, cancel := budget.DeadlineContext(ctx)
	defer cancel()

	var meta Meta
	participants, err := fetchProfiles(dctx, budget, run.Group.Participants, tools, 1)
	if err != nil && !isLimitErr(err) {
		return agenthttp.CandidateOutcome{}, buildMeta(budget, meta), err
	}
	if isLimitErr(err) {
		applyLimitWarning(&meta, err)
		return agenthttp.CandidateOutcome{}, buildMeta(budget, meta), err
	}

	if err := budget.Reserve("search_places", map[string]any{}); err != nil {
		applyLimitWarning(&meta, err)
		return agenthttp.CandidateOutcome{}, buildMeta(budget, meta), err
	}
	catalogPlaces, err := tools.SearchPlaces(dctx, places.Filter{})
	if err != nil {
		return agenthttp.CandidateOutcome{}, buildMeta(budget, meta), err
	}
	if len(catalogPlaces) < 8 {
		return agenthttp.CandidateOutcome{}, buildMeta(budget, meta), errors.New("insufficient eligible catalog places")
	}

	if err := budget.CheckTime(); err != nil {
		applyLimitWarning(&meta, err)
		fallback := deterministicCandidates(catalogPlaces, participants, run.Trip, 10)
		return agenthttp.CandidateOutcome{Candidates: fallback, Warning: meta.Warning}, buildMeta(budget, meta), nil
	}

	shortlist := prefilterPlaces(catalogPlaces, participants, run.Trip, 40)
	prompt := CandidatePrompt{
		Trip:         run.Trip,
		GroupCapVND:  run.Group.CapVND,
		Participants: participants,
		Places:       summarizePlaces(shortlist),
		Holidays:     holidays.ForDates(run.Trip.Dates),
	}
	out, usage, err := r.model.ScoreCandidates(dctx, prompt)
	meta.Usage.Add(usage)
	if err != nil {
		if budget.CheckTime() != nil || errors.Is(err, context.DeadlineExceeded) {
			applyLimitWarning(&meta, ErrTimeLimit)
			fallback := deterministicCandidates(catalogPlaces, participants, run.Trip, 10)
			return agenthttp.CandidateOutcome{Candidates: fallback, Warning: meta.Warning}, buildMeta(budget, meta), nil
		}
		return agenthttp.CandidateOutcome{}, buildMeta(budget, meta), err
	}
	if err := ValidateCandidateOutput(out); err != nil {
		fallback := deterministicCandidates(catalogPlaces, participants, run.Trip, 10)
		meta.Warning = "Model candidate output failed schema check; showing best eligible places."
		return agenthttp.CandidateOutcome{Candidates: fallback, Warning: meta.Warning}, buildMeta(budget, meta), nil
	}

	eligibleSet := make(map[string]bool, len(catalogPlaces))
	for _, p := range catalogPlaces {
		eligibleSet[p.ID] = true
	}
	scored := append([]CandidateScore(nil), out.Candidates...)
	sort.SliceStable(scored, func(i, j int) bool { return scored[i].Score > scored[j].Score })

	chosen := make([]string, 0, 12)
	seen := make(map[string]bool, 12)
	for _, c := range scored {
		if eligibleSet[c.PlaceID] && !seen[c.PlaceID] {
			seen[c.PlaceID] = true
			chosen = append(chosen, c.PlaceID)
			if len(chosen) == 12 {
				break
			}
		}
	}
	if len(chosen) < 8 {
		for _, id := range deterministicCandidates(catalogPlaces, participants, run.Trip, 12) {
			if !seen[id] {
				seen[id] = true
				chosen = append(chosen, id)
				if len(chosen) == 8 {
					break
				}
			}
		}
	}
	return agenthttp.CandidateOutcome{Candidates: chosen, Warning: meta.Warning}, buildMeta(budget, meta), nil
}

// GenerateSchedule implements agenthttp.Runner.
func (r *Runner) GenerateSchedule(ctx context.Context, run agenthttp.ScheduleRun, tools agenthttp.Tools) ([]agenthttp.Stop, error) {
	outcome, _, err := r.GenerateScheduleWithMeta(ctx, run, tools)
	return outcome.Stops, err
}

// GenerateScheduleDetailed implements agenthttp.DetailedRunner.
func (r *Runner) GenerateScheduleDetailed(ctx context.Context, run agenthttp.ScheduleRun, tools agenthttp.Tools) (agenthttp.ScheduleOutcome, error) {
	outcome, _, err := r.GenerateScheduleWithMeta(ctx, run, tools)
	return outcome, err
}

// GenerateScheduleObserved implements agenthttp.ObservedRunner.
func (r *Runner) GenerateScheduleObserved(ctx context.Context, run agenthttp.ScheduleRun, tools agenthttp.Tools) (agenthttp.ScheduleOutcome, agenthttp.RunMeta, error) {
	outcome, meta, err := r.GenerateScheduleWithMeta(ctx, run, tools)
	return outcome, r.toRunMeta(meta), err
}

func (r *Runner) toRunMeta(meta Meta) agenthttp.RunMeta {
	modelName := ""
	if r != nil && r.model != nil {
		if named, ok := r.model.(interface{ ModelName() string }); ok {
			modelName = named.ModelName()
		}
	}
	return agenthttp.RunMeta{
		Model:        modelName,
		LimitHit:     meta.LimitHit,
		ToolCalls:    meta.ToolCalls,
		ToolNames:    toolNames(meta.ToolLog),
		RepairRounds: meta.RepairRounds,
		Elapsed:      meta.Elapsed,
		PromptTokens: meta.Usage.PromptTokens,
		OutputTokens: meta.Usage.CandidatesTokens,
	}
}

func toolNames(log []ToolCallRecord) []string {
	out := make([]string, 0, len(log))
	for _, call := range log {
		out = append(out, call.Tool)
	}
	return out
}

// GenerateScheduleWithMeta builds and repairs a schedule within hard limits, returning metadata.
func (r *Runner) GenerateScheduleWithMeta(ctx context.Context, run agenthttp.ScheduleRun, tools agenthttp.Tools) (agenthttp.ScheduleOutcome, Meta, error) {
	if r == nil || r.model == nil || tools == nil {
		return agenthttp.ScheduleOutcome{}, Meta{}, errors.New("runner or tools unavailable")
	}
	stageLimits := r.limits
	if stageLimits.MaxToolCalls == DefaultMaxToolCalls {
		// Combined with Stage 1 (at most 2-3 calls), Stage 2 stays within the 12-call global budget.
		stageLimits.MaxToolCalls = 10
	}
	budget := NewBudget(stageLimits, r.now)
	evalOut, err := r.runScheduleLoop(ctx, budget, run, tools, false)
	if err != nil {
		return agenthttp.ScheduleOutcome{}, evalOut.Meta, err
	}
	return agenthttp.ScheduleOutcome{
		Stops:   evalOut.Stops,
		Warning: evalOut.Meta.Warning,
	}, evalOut.Meta, nil
}

// PlanRequest runs the complete single-pass agent flow for CLI evaluation under one 12-call / 90s / 2-repair budget.
func (r *Runner) PlanRequest(ctx context.Context, run agenthttp.CandidateRun, tools agenthttp.Tools) (EvalOutcome, error) {
	if r == nil || r.model == nil || tools == nil {
		return EvalOutcome{}, errors.New("runner or tools unavailable")
	}
	budget := NewBudget(r.limits, r.now)
	schedRun := agenthttp.ScheduleRun{
		Trip:  run.Trip,
		Group: run.Group,
	}
	return r.runScheduleLoop(ctx, budget, schedRun, tools, true)
}

func (r *Runner) runScheduleLoop(ctx context.Context, budget *Budget, run agenthttp.ScheduleRun, tools agenthttp.Tools, singlePass bool) (EvalOutcome, error) {
	dctx, cancel := budget.DeadlineContext(ctx)
	defer cancel()

	var meta Meta
	var participants []ParticipantSummary
	if singlePass {
		var err error
		participants, err = fetchProfiles(dctx, budget, run.Group.Participants, tools, 1)
		if err != nil {
			applyLimitWarning(&meta, err)
			return EvalOutcome{Meta: buildMeta(budget, meta)}, err
		}
	} else {
		participants = make([]ParticipantSummary, 0, len(run.Group.Participants))
		for _, p := range run.Group.Participants {
			participants = append(participants, ParticipantSummary{Alias: p.Alias, CapVND: p.CapVND, Interests: []string{}})
		}
	}

	if err := budget.Reserve("search_places", map[string]any{}); err != nil {
		applyLimitWarning(&meta, err)
		return EvalOutcome{Meta: buildMeta(budget, meta)}, err
	}
	allPlaces, err := tools.SearchPlaces(dctx, places.Filter{})
	if err != nil {
		return EvalOutcome{Meta: buildMeta(budget, meta)}, err
	}

	allowed := filterAllowedPlaces(allPlaces, run.Candidates, run.Removed)
	if len(allowed) == 0 {
		return EvalOutcome{Meta: buildMeta(budget, meta)}, errors.New("no allowed places available")
	}

	// Single-pass mode lets the model rank candidates first if time allows.
	if singlePass && budget.CheckTime() == nil {
		shortlist := prefilterPlaces(allowed, participants, run.Trip, 40)
		candOut, usage, scoreErr := r.model.ScoreCandidates(dctx, CandidatePrompt{
			Trip:         run.Trip,
			GroupCapVND:  run.Group.CapVND,
			Participants: participants,
			Places:       summarizePlaces(shortlist),
		})
		meta.Usage.Add(usage)
		if scoreErr == nil && ValidateCandidateOutput(candOut) == nil {
			allowed = reorderByScores(allowed, candOut.Candidates)
		}
	}

	// Fetch weather (1 tool call).
	weatherPlaceID := run.Trip.StartPlaceID
	for _, p := range allowed {
		if p.IndoorOutdoor != "indoor" {
			weatherPlaceID = p.ID
			break
		}
	}
	var rainSummaries []RainWindowSummary
	if err := budget.Reserve("get_weather", map[string]any{"date": run.Trip.Dates[0]}); err != nil {
		applyLimitWarning(&meta, err)
		return EvalOutcome{Meta: buildMeta(budget, meta)}, err
	}
	if forecast, wErr := tools.GetWeather(dctx, weatherPlaceID); wErr == nil {
		rainSummaries = summarizeWeather(forecast, run.Trip.Dates)
	}

	// Select a focused set of candidate places to inspect menus & travel times while reserving
	// enough tool-call budget for compute_cost, validate_plan, and up to MaxRepairRounds.
	lowestCap := computeLowestCap(run.Group.Participants)
	working := selectWorkingPlaces(allowed, run.Pinned, run.Trip, rainSummaries, lowestCap, run.Group.CapVND, len(run.Group.Participants))

	// Reserve calls for compute_cost (1) + initial validate_plan (1) + repair rounds.
	reservedForEval := 2 + r.limits.MaxRepairRounds
	if reservedForEval > budget.RemainingCalls() {
		reservedForEval = minInt(2, budget.RemainingCalls())
	}

	menus := make(map[string][]MenuItemSummary)
	rawMenus := make(map[string][]places.MenuItem)
	inspected := make([]places.Place, 0, len(working))

	// Determine how many places we can afford to inspect (each needs 1 get_menu + 1 start->place travel call).
	availableForInspect := budget.RemainingCalls() - reservedForEval
	maxInspect := availableForInspect / 2
	if maxInspect > 2 && len(run.Pinned) <= 2 {
		// Cap to 2 places so there is room for both start->place edges AND inter-stop travel.
		maxInspect = 2
	}
	if maxInspect < len(run.Pinned) && availableForInspect >= len(run.Pinned) {
		maxInspect = len(run.Pinned)
	}
	if maxInspect < 1 && budget.RemainingCalls() >= 3 {
		maxInspect = 1
	}
	if maxInspect > len(working) {
		maxInspect = len(working)
	}

	for i := 0; i < maxInspect; i++ {
		p := working[i]
		if err := budget.Reserve("get_menu", map[string]any{"place": p.ID}); err != nil {
			applyLimitWarning(&meta, err)
			break
		}
		items, mErr := tools.GetMenu(dctx, p.ID)
		if mErr != nil || len(items) == 0 {
			continue
		}
		rawMenus[p.ID] = items
		menus[p.ID] = summarizeMenu(items)
		inspected = append(inspected, p)
	}

	if len(inspected) == 0 {
		if meta.LimitHit != "" {
			return EvalOutcome{Meta: buildMeta(budget, meta)}, limitErrFor(meta.LimitHit)
		}
		return EvalOutcome{Meta: buildMeta(budget, meta)}, errors.New("no menu data available for candidates")
	}

	travelMap := make(map[[2]string]int)
	travelEdges := make([]TravelEdge, 0)
	recordTravel := func(from, to string) bool {
		if from == "" || to == "" || from == to {
			return true
		}
		key := [2]string{from, to}
		if _, ok := travelMap[key]; ok {
			return true
		}
		if budget.RemainingCalls() <= reservedForEval {
			return false
		}
		if err := budget.Reserve("get_travel_time", map[string]any{"from": from, "to": to}); err != nil {
			applyLimitWarning(&meta, err)
			return false
		}
		tt, tErr := tools.GetTravelTime(dctx, from, to)
		if tErr == nil {
			travelMap[key] = tt.Minutes
			travelEdges = append(travelEdges, TravelEdge{From: from, To: to, Minutes: tt.Minutes})
		}
		return true
	}

	// Fetch start -> every inspected place FIRST so day-1 start travel is always known.
	for _, p := range inspected {
		if !recordTravel(run.Trip.StartPlaceID, p.ID) {
			break
		}
	}
	for i := 1; i < len(inspected); i++ {
		if !recordTravel(inspected[i-1].ID, inspected[i].ID) {
			break
		}
	}

	prompt := SchedulePrompt{
		Trip:                 run.Trip,
		GroupCapVND:          run.Group.CapVND,
		LowestPersonalCapVND: lowestCap,
		Participants:         participants,
		Candidates:           summarizePlaces(inspected),
		Pinned:               nonNilStrings(run.Pinned),
		Removed:              nonNilStrings(run.Removed),
		Menus:                menus,
		Travel:               travelEdges,
		Weather:              rainSummaries,
		Holidays:             holidays.ForDates(run.Trip.Dates),
	}

	aliases := make([]string, len(participants))
	for i, p := range participants {
		aliases[i] = p.Alias
	}
	placeByID := make(map[string]places.Place, len(inspected))
	for _, p := range inspected {
		placeByID[p.ID] = p
	}

	var bestStops []agenthttp.Stop
	var bestCost map[string]int64
	var bestTotal int64
	bestViolations := -1
	var bestReasons []string
	var prevProposed []ProposedStop
	var prevViolationText []string

	evaluate := func(stops []agenthttp.Stop, needCost bool) ([]string, map[string]int64, int64, error) {
		evalStops := toEvalStops(stops, aliases)
		var memberCost map[string]int64
		var totalCost int64
		if needCost {
			if err := budget.Reserve("compute_cost", map[string]any{"stops": evalStops}); err != nil {
				return nil, nil, 0, err
			}
			costRes, cErr := tools.ComputeCost(dctx, stops)
			if cErr == nil {
				memberCost = costRes.MemberVND
				totalCost = costRes.TotalVND
			}
		}
		if err := budget.Reserve("validate_plan", map[string]any{"stops": evalStops}); err != nil {
			return nil, memberCost, totalCost, err
		}
		valRes, vErr := tools.ValidatePlan(dctx, stops)
		if vErr != nil {
			return []string{"validate_plan_error"}, memberCost, totalCost, nil
		}
		if len(valRes.MemberVND) > 0 {
			memberCost = valRes.MemberVND
			totalCost = valRes.TotalVND
		}
		reasons := formatViolations(valRes.Violations, stops, placeByID)
		reasons = append(reasons, checkTripRules(stops, run.Trip, travelMap)...)
		return reasons, memberCost, totalCost, nil
	}

	updateBest := func(stops []agenthttp.Stop, violations []string, cost map[string]int64, total int64) {
		if len(stops) == 0 {
			return
		}
		if bestViolations == -1 || len(violations) < bestViolations {
			bestStops = stops
			bestCost = cost
			bestTotal = total
			bestViolations = len(violations)
			bestReasons = violations
		}
	}

	// finishBest returns the best draft, but never one that breaks a cap or the group
	// total: such a draft is replaced by a cheaper fallback worked out by code.
	finishBest := func() (EvalOutcome, error) {
		if hasMoneyViolation(bestReasons) || overBudget(bestCost, bestTotal, lowestCap, run.Group.CapVND) {
			fallback := buildFallbackStops(run.Trip, aliases, inspected, rawMenus, travelMap, rainSummaries, run.Pinned, lowestCap, run.Group.CapVND)
			var safe []agenthttp.Stop
			var cost map[string]int64
			var total int64
			// Keep the model's places and times first (they passed the other checks),
			// only cheaper items; then the code-built fallback.
			for _, cand := range [][]agenthttp.Stop{bestStops, fallback} {
				safe, cost, total = withinBudget(cheapestItems(cand, placeByID, rawMenus, aliases), rawMenus, lowestCap, run.Group.CapVND)
				if len(safe) > 0 {
					break
				}
			}
			applyLimitWarning(&meta, ErrRepairLimit)
			if len(safe) == 0 {
				return EvalOutcome{Meta: buildMeta(budget, meta)}, errors.New("no draft within the budget")
			}
			bestStops, bestCost, bestTotal = safe, cost, total
		}
		return finishOutcome(bestStops, bestCost, bestTotal, aliases, budget, meta)
	}

	// Round 0: initial schedule proposal.
	if err := budget.CheckTime(); err != nil {
		applyLimitWarning(&meta, err)
		fallback := buildFallbackStops(run.Trip, aliases, inspected, rawMenus, travelMap, rainSummaries, run.Pinned, lowestCap, run.Group.CapVND)
		return finishOutcome(fallback, bestCost, bestTotal, aliases, budget, meta)
	}

	schedOut, usage, propErr := r.model.ProposeSchedule(dctx, prompt)
	meta.Usage.Add(usage)
	if propErr != nil {
		if budget.CheckTime() != nil || errors.Is(propErr, context.DeadlineExceeded) {
			applyLimitWarning(&meta, ErrTimeLimit)
			fallback := buildFallbackStops(run.Trip, aliases, inspected, rawMenus, travelMap, rainSummaries, run.Pinned, lowestCap, run.Group.CapVND)
			return finishOutcome(fallback, bestCost, bestTotal, aliases, budget, meta)
		}
		if isTransientModelError(propErr) {
			// A provider rate limit or temporary outage can happen after all trusted
			// inputs have been collected. Keep the request usable with the
			// deterministic fallback instead of recording a missing
			// plan in the eval output.
			fallback := buildFallbackStops(run.Trip, aliases, inspected, rawMenus, travelMap, rainSummaries, run.Pinned, lowestCap, run.Group.CapVND)
			return finishOutcome(fallback, bestCost, bestTotal, aliases, budget, meta)
		}
		if !errors.Is(propErr, ErrInvalidModelOutput) {
			return EvalOutcome{Meta: buildMeta(budget, meta)}, propErr
		}
		// Broken or off-schema JSON is one failed attempt: the repair loop gets the error.
		prevViolationText = []string{propErr.Error()}
	} else if err := ValidateScheduleOutput(schedOut, run.Trip.Dates, aliases); err != nil {
		prevViolationText = []string{err.Error()}
	} else {
		stops, convErr := convertProposedStops(schedOut.Stops, run.Trip)
		if convErr != nil {
			prevViolationText = []string{convErr.Error()}
		} else {
			prevProposed = schedOut.Stops
			violations, mCost, tCost, evalErr := evaluate(stops, true)
			if isLimitErr(evalErr) {
				applyLimitWarning(&meta, evalErr)
				updateBest(stops, []string{"unvalidated"}, mCost, tCost)
				return finishBest()
			}
			updateBest(stops, violations, mCost, tCost)
			if len(violations) == 0 {
				return finishOutcome(bestStops, bestCost, bestTotal, aliases, budget, meta)
			}
			prevViolationText = violations
		}
	}

	// Repair loop: strictly capped at MaxRepairRounds.
	for round := 1; round <= r.limits.MaxRepairRounds; round++ {
		if err := budget.CheckTime(); err != nil {
			applyLimitWarning(&meta, err)
			break
		}
		if budget.RemainingCalls() < 1 {
			applyLimitWarning(&meta, ErrToolLimit)
			break
		}
		meta.RepairRounds = round
		repairedOut, repUsage, repErr := r.model.RepairSchedule(dctx, RepairPrompt{
			Schedule:   prompt,
			Previous:   prevProposed,
			Violations: prevViolationText,
			Round:      round,
		})
		meta.Usage.Add(repUsage)
		if repErr != nil {
			if budget.CheckTime() != nil || errors.Is(repErr, context.DeadlineExceeded) {
				applyLimitWarning(&meta, ErrTimeLimit)
				break
			}
			prevViolationText = []string{"repair model error"}
			continue
		}
		if err := ValidateScheduleOutput(repairedOut, run.Trip.Dates, aliases); err != nil {
			prevViolationText = []string{err.Error()}
			continue
		}
		stops, convErr := convertProposedStops(repairedOut.Stops, run.Trip)
		if convErr != nil {
			prevViolationText = []string{convErr.Error()}
			continue
		}
		prevProposed = repairedOut.Stops
		needCost := budget.RemainingCalls() >= 2 && bestCost == nil
		violations, mCost, tCost, evalErr := evaluate(stops, needCost)
		if isLimitErr(evalErr) {
			applyLimitWarning(&meta, evalErr)
			updateBest(stops, []string{"unvalidated"}, mCost, tCost)
			break
		}
		updateBest(stops, violations, mCost, tCost)
		if len(violations) == 0 {
			return finishOutcome(bestStops, bestCost, bestTotal, aliases, budget, meta)
		}
		prevViolationText = violations
	}

	if meta.LimitHit == "" && bestViolations != 0 {
		applyLimitWarning(&meta, ErrRepairLimit)
	}
	if len(bestStops) == 0 {
		bestStops = buildFallbackStops(run.Trip, aliases, inspected, rawMenus, travelMap, rainSummaries, run.Pinned, lowestCap, run.Group.CapVND)
		if len(bestStops) > 0 && bestCost == nil {
			bestCost, bestTotal = estimateFallbackCost(bestStops, rawMenus)
		}
	}
	return finishBest()
}

// hasMoneyViolation reports whether the validator flagged a cap or the group total.
func hasMoneyViolation(reasons []string) bool {
	for _, r := range reasons {
		if strings.HasPrefix(r, "personal_cap") || strings.HasPrefix(r, "group_cap") {
			return true
		}
	}
	return false
}

// overBudget checks code-computed costs against the lowest cap and the group total.
func overBudget(member map[string]int64, total int64, lowestCap *int64, groupCap int64) bool {
	// Same reading as planvalidation: a group total of 0 allows no spending.
	if total > groupCap {
		return true
	}
	if lowestCap != nil {
		for _, spent := range member {
			if spent > *lowestCap {
				return true
			}
		}
	}
	return false
}

// cheapestItems gives every member the cheapest valid item (the ticket where a place has
// one) at each stop, keeping places and times.
func cheapestItems(stops []agenthttp.Stop, placeByID map[string]places.Place, menus map[string][]places.MenuItem, aliases []string) []agenthttp.Stop {
	out := make([]agenthttp.Stop, 0, len(stops))
	for _, s := range stops {
		p, ok := placeByID[s.PlaceID]
		items := menus[s.PlaceID]
		if !ok || len(items) == 0 {
			continue
		}
		chosen := pickCheapestValidItem(p, items)
		sels := make([]agenthttp.Selection, 0, len(aliases))
		for _, alias := range aliases {
			sels = append(sels, agenthttp.Selection{ParticipantAlias: alias, ItemID: chosen.ItemID, Quantity: 1})
		}
		out = append(out, agenthttp.Stop{PlaceID: s.PlaceID, Start: s.Start, End: s.End, Selections: sels})
	}
	return out
}

// withinBudget keeps the stops whose items all have a known price, then drops stops until
// nobody is over the lowest cap and the group is within its total. It drops the last stop
// of a day first, so the travel time into every remaining stop is unchanged, and prefers
// days with more than one stop so no day is left empty while another choice exists.
func withinBudget(stops []agenthttp.Stop, menus map[string][]places.MenuItem, lowestCap *int64, groupCap int64) ([]agenthttp.Stop, map[string]int64, int64) {
	priced := make([]agenthttp.Stop, 0, len(stops))
	for _, s := range stops {
		known := make(map[string]bool)
		for _, it := range menus[s.PlaceID] {
			if it.PriceVND != nil {
				known[it.ItemID] = true
			}
		}
		ok := len(s.Selections) > 0
		for _, sel := range s.Selections {
			if !known[sel.ItemID] {
				ok = false
				break
			}
		}
		if ok {
			priced = append(priced, s)
		}
	}
	for len(priced) > 0 {
		member, total := estimateFallbackCost(priced, menus)
		if !overBudget(member, total, lowestCap, groupCap) {
			return priced, member, total
		}
		priced = dropOneStop(priced, menus)
	}
	return nil, nil, 0
}

// dropOneStop removes the most expensive stop among the last stops of each day, choosing
// from days with more than one stop when there are any.
func dropOneStop(stops []agenthttp.Stop, menus map[string][]places.MenuItem) []agenthttp.Stop {
	day := func(s agenthttp.Stop) string { return s.Start.In(vietnamLoc).Format("2006-01-02") }
	count := make(map[string]int)
	last := make(map[string]int)
	for i, s := range stops {
		d := day(s)
		count[d]++
		if j, ok := last[d]; !ok || s.Start.After(stops[j].Start) {
			last[d] = i
		}
	}
	stopCost := func(s agenthttp.Stop) int64 {
		_, total := estimateFallbackCost([]agenthttp.Stop{s}, menus)
		return total
	}
	days := make([]string, 0, len(last))
	for d := range last {
		days = append(days, d)
	}
	sort.Strings(days)
	pick := -1
	for _, multiOnly := range []bool{true, false} {
		for _, d := range days {
			i := last[d]
			if multiOnly && count[d] < 2 {
				continue
			}
			if pick == -1 || stopCost(stops[i]) > stopCost(stops[pick]) {
				pick = i
			}
		}
		if pick != -1 {
			break
		}
	}
	out := make([]agenthttp.Stop, 0, len(stops)-1)
	out = append(out, stops[:pick]...)
	return append(out, stops[pick+1:]...)
}

func finishOutcome(stops []agenthttp.Stop, memberCost map[string]int64, totalCost int64, aliases []string, budget *Budget, meta Meta) (EvalOutcome, error) {
	if len(stops) == 0 {
		if meta.LimitHit != "" {
			return EvalOutcome{Meta: buildMeta(budget, meta)}, limitErrFor(meta.LimitHit)
		}
		return EvalOutcome{Meta: buildMeta(budget, meta)}, errors.New("no usable draft produced")
	}
	return EvalOutcome{
		Stops:     stops,
		EvalStops: toEvalStops(stops, aliases),
		MemberVND: memberCost,
		TotalVND:  totalCost,
		Meta:      buildMeta(budget, meta),
	}, nil
}

func buildMeta(budget *Budget, meta Meta) Meta {
	meta.ToolCalls = budget.ToolCalls()
	meta.Elapsed = budget.Elapsed()
	meta.ToolLog = budget.Logs()
	return meta
}

func isLimitErr(err error) bool {
	return errors.Is(err, ErrTimeLimit) || errors.Is(err, ErrToolLimit) || errors.Is(err, ErrRepairLimit)
}

func isTransientModelError(err error) bool {
	if err == nil {
		return false
	}
	message := strings.ToLower(err.Error())
	return strings.Contains(message, "status 429") ||
		strings.Contains(message, "status 503") ||
		strings.Contains(message, "resource_exhausted") ||
		strings.Contains(message, "service_unavailable")
}

func limitErrFor(hit string) error {
	switch hit {
	case "time_limit":
		return ErrTimeLimit
	case "tool_calls":
		return ErrToolLimit
	case "repair_rounds":
		return ErrRepairLimit
	default:
		return errors.New("agent limit reached")
	}
}

func applyLimitWarning(meta *Meta, err error) {
	if meta.LimitHit != "" {
		return
	}
	switch {
	case errors.Is(err, ErrTimeLimit):
		meta.LimitHit = "time_limit"
		meta.Warning = warningTimeLimit
	case errors.Is(err, ErrToolLimit):
		meta.LimitHit = "tool_calls"
		meta.Warning = warningToolLimit
	case errors.Is(err, ErrRepairLimit):
		meta.LimitHit = "repair_rounds"
		meta.Warning = warningRepairLimit
	}
}

func fetchProfiles(ctx context.Context, budget *Budget, participants []agenthttp.Participant, tools agenthttp.Tools, maxCalls int) ([]ParticipantSummary, error) {
	out := make([]ParticipantSummary, 0, len(participants))
	for i, p := range participants {
		interests := []string{}
		if i < maxCalls {
			if err := budget.Reserve("get_profile", map[string]any{"member": p.Alias}); err != nil {
				return nil, err
			}
			prof, err := tools.GetProfile(ctx, p.Alias)
			if err != nil {
				return nil, err
			}
			if prof.Interests != nil {
				interests = append([]string(nil), prof.Interests...)
			}
		}
		out = append(out, ParticipantSummary{
			Alias:     p.Alias,
			CapVND:    p.CapVND,
			Interests: interests,
		})
	}
	return out, nil
}

func filterAllowedPlaces(all []places.Place, candidates, removed []string) []places.Place {
	remSet := make(map[string]bool, len(removed))
	for _, id := range removed {
		remSet[id] = true
	}
	candSet := make(map[string]bool, len(candidates))
	for _, id := range candidates {
		candSet[id] = true
	}
	out := make([]places.Place, 0, len(all))
	for _, p := range all {
		if remSet[p.ID] {
			continue
		}
		if len(candSet) > 0 && !candSet[p.ID] {
			continue
		}
		out = append(out, p)
	}
	return out
}

func prefilterPlaces(all []places.Place, participants []ParticipantSummary, trip agenthttp.TripRequest, limit int) []places.Place {
	interestSet := make(map[string]bool)
	for _, p := range participants {
		for _, tag := range p.Interests {
			interestSet[strings.ToLower(tag)] = true
		}
	}
	weekdays := tripWeekdays(trip.Dates)
	type scored struct {
		place places.Place
		score int
	}
	ranked := make([]scored, 0, len(all))
	for _, p := range all {
		s := 0
		if openDuringWindow(p, trip) {
			s += 10
		} else if openOnAnyDay(p, weekdays) {
			s += 2
		}
		for _, tag := range p.Interests {
			if interestSet[strings.ToLower(tag)] {
				s += 3
			}
		}
		if interestSet[strings.ToLower(p.Category)] {
			s += 2
		}
		if p.IndoorOutdoor == "indoor" {
			s++
		}
		ranked = append(ranked, scored{place: p, score: s})
	}
	sort.SliceStable(ranked, func(i, j int) bool {
		if ranked[i].score != ranked[j].score {
			return ranked[i].score > ranked[j].score
		}
		return ranked[i].place.ID < ranked[j].place.ID
	})
	if len(ranked) > limit {
		ranked = ranked[:limit]
	}
	out := make([]places.Place, len(ranked))
	for i, r := range ranked {
		out[i] = r.place
	}
	return out
}

func deterministicCandidates(all []places.Place, participants []ParticipantSummary, trip agenthttp.TripRequest, count int) []string {
	ranked := prefilterPlaces(all, participants, trip, count)
	out := make([]string, 0, len(ranked))
	for _, p := range ranked {
		out = append(out, p.ID)
	}
	return out
}

func reorderByScores(all []places.Place, scores []CandidateScore) []places.Place {
	scoreMap := make(map[string]float64, len(scores))
	for _, s := range scores {
		scoreMap[s.PlaceID] = s.Score
	}
	out := append([]places.Place(nil), all...)
	sort.SliceStable(out, func(i, j int) bool {
		si, oki := scoreMap[out[i].ID]
		sj, okj := scoreMap[out[j].ID]
		if oki != okj {
			return oki
		}
		if si != sj {
			return si > sj
		}
		return out[i].ID < out[j].ID
	})
	return out
}

func selectWorkingPlaces(allowed []places.Place, pinned []string, trip agenthttp.TripRequest, rain []RainWindowSummary, lowestCap *int64, groupCap int64, memberCount int) []places.Place {
	pinSet := make(map[string]bool, len(pinned))
	for _, id := range pinned {
		pinSet[id] = true
	}
	rainyTrip := false
	for _, w := range rain {
		if len(w.RainyHours) > 0 {
			rainyTrip = true
		}
	}
	perPersonCap := lowestCap
	if memberCount > 0 {
		share := groupCap / int64(memberCount)
		if perPersonCap == nil || share < *perPersonCap {
			perPersonCap = &share
		}
	}
	weekdays := tripWeekdays(trip.Dates)

	pinnedPlaces := make([]places.Place, 0, len(pinned))
	others := make([]places.Place, 0, len(allowed))
	for _, p := range allowed {
		if pinSet[p.ID] {
			pinnedPlaces = append(pinnedPlaces, p)
			continue
		}
		if !openDuringWindow(p, trip) {
			continue
		}
		if perPersonCap != nil && p.TicketPriceVND != nil && int64(*p.TicketPriceVND) > *perPersonCap {
			continue
		}
		others = append(others, p)
	}
	if len(others) == 0 {
		for _, p := range allowed {
			if !pinSet[p.ID] && openOnAnyDay(p, weekdays) {
				others = append(others, p)
			}
		}
	}
	if len(others) == 0 {
		for _, p := range allowed {
			if !pinSet[p.ID] {
				others = append(others, p)
			}
		}
	}
	sort.SliceStable(others, func(i, j int) bool {
		// Prefer indoor if rain is expected and prefer cheaper places under tight budgets.
		iIndoor := others[i].IndoorOutdoor == "indoor"
		jIndoor := others[j].IndoorOutdoor == "indoor"
		if rainyTrip && iIndoor != jIndoor {
			return iIndoor
		}
		// With almost no money, inspect places that usually have a free entry first.
		if perPersonCap != nil && *perPersonCap < 50000 {
			iFree, jFree := likelyFreeEntry(others[i]), likelyFreeEntry(others[j])
			if iFree != jFree {
				return iFree
			}
		}
		if perPersonCap != nil && *perPersonCap <= 200000 && others[i].PriceLevel != others[j].PriceLevel {
			return others[i].PriceLevel < others[j].PriceLevel
		}
		return false
	})
	return append(pinnedPlaces, others...)
}

func summarizePlaces(list []places.Place) []PlaceSummary {
	out := make([]PlaceSummary, 0, len(list))
	for _, p := range list {
		ticket := 0
		if p.TicketPriceVND != nil {
			ticket = *p.TicketPriceVND
		}
		out = append(out, PlaceSummary{
			ID:                 p.ID,
			Name:               p.Name,
			Category:           p.Category,
			District:           p.District,
			IndoorOutdoor:      p.IndoorOutdoor,
			PriceLevel:         p.PriceLevel,
			TicketPriceVND:     ticket,
			TypicalDurationMin: p.TypicalDurationMin,
			OpeningHours:       p.OpeningHours,
			Interests:          nonNilStrings(p.Interests),
		})
	}
	return out
}

func summarizeMenu(items []places.MenuItem) []MenuItemSummary {
	out := make([]MenuItemSummary, 0, len(items))
	for _, item := range items {
		price := 0
		if item.PriceVND != nil {
			price = *item.PriceVND
		}
		out = append(out, MenuItemSummary{
			ItemID:   item.ItemID,
			Name:     item.Name,
			Kind:     item.Kind,
			PriceVND: price,
		})
	}
	return out
}

func summarizeWeather(forecast weather.Forecast, dates []string) []RainWindowSummary {
	rainByDate := make(map[string][]int)
	inWindow := make(map[string]bool)
	for _, h := range forecast.Hours {
		local := h.Start.In(vietnamLoc)
		date := local.Format("2006-01-02")
		inWindow[date] = true
		if h.RainPercent > 60 {
			rainByDate[date] = append(rainByDate[date], local.Hour())
		}
	}
	out := make([]RainWindowSummary, 0, len(dates))
	for _, d := range dates {
		hours := rainByDate[d]
		sort.Ints(hours)
		if hours == nil {
			hours = []int{}
		}
		out = append(out, RainWindowSummary{
			Date:       d,
			RainyHours: hours,
			InForecast: inWindow[d],
		})
	}
	return out
}

func computeLowestCap(participants []agenthttp.Participant) *int64 {
	var lowest *int64
	for _, p := range participants {
		if p.CapVND != nil {
			if lowest == nil || *p.CapVND < *lowest {
				v := *p.CapVND
				lowest = &v
			}
		}
	}
	return lowest
}

func convertProposedStops(proposed []ProposedStop, trip agenthttp.TripRequest) ([]agenthttp.Stop, error) {
	dailyStart, err := parseStrictClock(trip.DailyStart)
	if err != nil {
		return nil, err
	}
	dailyEnd, err := parseStrictClock(trip.DailyEnd)
	if err != nil {
		return nil, err
	}
	out := make([]agenthttp.Stop, 0, len(proposed))
	for i, s := range proposed {
		day, err := time.ParseInLocation("2006-01-02", s.Date, vietnamLoc)
		if err != nil {
			return nil, fmt.Errorf("stop[%d] invalid date", i)
		}
		st, err := parseStrictClock(s.Start)
		if err != nil {
			return nil, fmt.Errorf("stop[%d] invalid start", i)
		}
		en, err := parseStrictClock(s.End)
		if err != nil {
			return nil, fmt.Errorf("stop[%d] invalid end", i)
		}
		startTime := time.Date(day.Year(), day.Month(), day.Day(), st.Hour(), st.Minute(), 0, 0, vietnamLoc)
		endTime := time.Date(day.Year(), day.Month(), day.Day(), en.Hour(), en.Minute(), 0, 0, vietnamLoc)
		boundStart := time.Date(day.Year(), day.Month(), day.Day(), dailyStart.Hour(), dailyStart.Minute(), 0, 0, vietnamLoc)
		boundEnd := time.Date(day.Year(), day.Month(), day.Day(), dailyEnd.Hour(), dailyEnd.Minute(), 0, 0, vietnamLoc)
		if startTime.Before(boundStart) || endTime.After(boundEnd) {
			return nil, fmt.Errorf("stop[%d] outside trip hours %s-%s", i, trip.DailyStart, trip.DailyEnd)
		}
		sels := make([]agenthttp.Selection, len(s.Selections))
		for j, sel := range s.Selections {
			sels[j] = agenthttp.Selection{
				ParticipantAlias: sel.ParticipantAlias,
				ItemID:           sel.ItemID,
				Quantity:         sel.Quantity,
			}
		}
		out = append(out, agenthttp.Stop{
			PlaceID:    s.PlaceID,
			Start:      startTime,
			End:        endTime,
			Selections: sels,
		})
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].Start.Before(out[j].Start) })
	return out, nil
}

func checkTripRules(stops []agenthttp.Stop, trip agenthttp.TripRequest, travel map[[2]string]int) []string {
	var violations []string
	dailyStart, _ := parseStrictClock(trip.DailyStart)
	byDate := make(map[string][]int)
	for i, s := range stops {
		date := s.Start.In(vietnamLoc).Format("2006-01-02")
		byDate[date] = append(byDate[date], i)
	}
	for _, d := range trip.Dates {
		indices := byDate[d]
		if len(indices) == 0 {
			violations = append(violations, fmt.Sprintf("empty_day: date %s has no stops", d))
			continue
		}
		firstIdx := indices[0]
		first := stops[firstIdx]
		if first.PlaceID != trip.StartPlaceID {
			mins, ok := travel[[2]string{trip.StartPlaceID, first.PlaceID}]
			if !ok {
				violations = append(violations, fmt.Sprintf("start_travel: stop %d (%s) has unknown travel time from %s; use a candidate with known travel from start", firstIdx, first.PlaceID, trip.StartPlaceID))
			} else {
				dayStart := first.Start.In(vietnamLoc)
				fromTime := time.Date(dayStart.Year(), dayStart.Month(), dayStart.Day(), dailyStart.Hour(), dailyStart.Minute(), 0, 0, vietnamLoc)
				gap := int(first.Start.Sub(fromTime).Minutes())
				if gap < mins {
					violations = append(violations, fmt.Sprintf("start_travel: stop %d starts %dm after %s but travel from %s takes %dm; start at or after %s", firstIdx, gap, trip.DailyStart, trip.StartPlaceID, mins, fromTime.Add(time.Duration(mins)*time.Minute).Format("15:04")))
				}
			}
		}
		for i := 1; i < len(indices); i++ {
			prevIdx := indices[i-1]
			currentIdx := indices[i]
			prev := stops[prevIdx]
			current := stops[currentIdx]
			if prev.PlaceID == current.PlaceID {
				continue
			}
			mins, ok := travel[[2]string{prev.PlaceID, current.PlaceID}]
			if !ok {
				violations = append(violations, fmt.Sprintf("travel_time: stop %d (%s) has unknown travel time from stop %d (%s)", currentIdx, current.PlaceID, prevIdx, prev.PlaceID))
				continue
			}
			gap := int(current.Start.Sub(prev.End).Minutes())
			if gap < mins {
				violations = append(violations, fmt.Sprintf("travel_time: stop %d (%s) starts %dm after stop %d (%s) but travel takes %dm", currentIdx, current.PlaceID, gap, prevIdx, prev.PlaceID, mins))
			}
		}
	}
	return violations
}

func formatViolations(violations []planvalidation.Violation, stops []agenthttp.Stop, placeByID map[string]places.Place) []string {
	out := make([]string, 0, len(violations))
	for _, v := range violations {
		detail := ""
		if v.Rule == "opening_hours" && v.StopIndex >= 0 && v.StopIndex < len(stops) {
			s := stops[v.StopIndex]
			if p, ok := placeByID[s.PlaceID]; ok {
				wd := strings.ToLower(s.Start.In(vietnamLoc).Weekday().String()[:3])
				detail = fmt.Sprintf(" — %s opening_hours on %s: %v; stop must fit completely inside one period", s.PlaceID, wd, p.OpeningHours[wd])
			}
		}
		if v.MemberID != "" {
			out = append(out, fmt.Sprintf("%s (stop %d, member %s)%s", v.Rule, v.StopIndex, v.MemberID, detail))
		} else {
			out = append(out, fmt.Sprintf("%s (stop %d)%s", v.Rule, v.StopIndex, detail))
		}
	}
	return out
}

func toEvalStops(stops []agenthttp.Stop, allAliases []string) []EvalStop {
	out := make([]EvalStop, 0, len(stops))
	for _, s := range stops {
		localStart := s.Start.In(vietnamLoc)
		localEnd := s.End.In(vietnamLoc)
		// Merge duplicate (participant, item) selections first so eval.mjs never sees a member twice in "for".
		type memberItem struct {
			alias string
			item  string
		}
		miOrder := make([]memberItem, 0, len(s.Selections))
		miQty := make(map[memberItem]int64, len(s.Selections))
		for _, sel := range s.Selections {
			key := memberItem{alias: sel.ParticipantAlias, item: sel.ItemID}
			if _, ok := miQty[key]; !ok {
				miOrder = append(miOrder, key)
			}
			miQty[key] += sel.Quantity
		}
		type itemKey struct {
			id  string
			qty int64
		}
		order := make([]itemKey, 0)
		membersByKey := make(map[itemKey][]string)
		for _, mi := range miOrder {
			k := itemKey{id: mi.item, qty: miQty[mi]}
			if _, exists := membersByKey[k]; !exists {
				order = append(order, k)
			}
			membersByKey[k] = append(membersByKey[k], mi.alias)
		}
		items := make([]EvalItem, 0, len(order))
		for _, k := range order {
			forList := membersByKey[k]
			sort.Strings(forList)
			ei := EvalItem{Item: k.id}
			if k.qty != 1 {
				ei.Qty = k.qty
			}
			if len(forList) != len(allAliases) {
				ei.For = forList
			}
			items = append(items, ei)
		}
		out = append(out, EvalStop{
			Date:  localStart.Format("2006-01-02"),
			Place: s.PlaceID,
			Start: localStart.Format("15:04"),
			End:   localEnd.Format("15:04"),
			Items: items,
		})
	}
	return out
}

func buildFallbackStops(trip agenthttp.TripRequest, aliases []string, inspected []places.Place, menus map[string][]places.MenuItem, travel map[[2]string]int, _ []RainWindowSummary, pinned []string, _ *int64, _ int64) []agenthttp.Stop {
	dailyStart, err1 := parseStrictClock(trip.DailyStart)
	dailyEnd, err2 := parseStrictClock(trip.DailyEnd)
	if err1 != nil || err2 != nil || len(inspected) == 0 || len(aliases) == 0 {
		return nil
	}
	ordered := append([]places.Place(nil), inspected...)
	pinSet := make(map[string]bool, len(pinned))
	for _, id := range pinned {
		pinSet[id] = true
	}
	sort.SliceStable(ordered, func(i, j int) bool {
		return pinSet[ordered[i].ID] && !pinSet[ordered[j].ID]
	})

	stops := make([]agenthttp.Stop, 0, len(trip.Dates))
	for dayIdx, dateStr := range trip.Dates {
		day, err := time.ParseInLocation("2006-01-02", dateStr, vietnamLoc)
		if err != nil {
			continue
		}
		wd := strings.ToLower(day.Weekday().String()[:3])
		p := ordered[dayIdx%len(ordered)]
		boundStartMin := dailyStart.Hour()*60 + dailyStart.Minute()
		boundEndMin := dailyEnd.Hour()*60 + dailyEnd.Minute()
		startOffset := travel[[2]string{trip.StartPlaceID, p.ID}]
		if p.ID == trip.StartPlaceID {
			startOffset = 0
		}
		earliestStart := boundStartMin + startOffset
		visitStartMin, visitEndMin := pickOpenSlot(p, wd, earliestStart, boundEndMin)
		for _, cand := range ordered {
			if len(menus[cand.ID]) == 0 {
				continue
			}
			off := travel[[2]string{trip.StartPlaceID, cand.ID}]
			if cand.ID == trip.StartPlaceID {
				off = 0
			}
			sMin, eMin := pickOpenSlot(cand, wd, boundStartMin+off, boundEndMin)
			if eMin > sMin && (pinSet[cand.ID] || visitEndMin <= visitStartMin) {
				p = cand
				visitStartMin, visitEndMin = sMin, eMin
				if pinSet[cand.ID] {
					break
				}
			}
		}
		items := menus[p.ID]
		if len(items) == 0 {
			continue
		}
		chosen := pickCheapestValidItem(p, items)
		if visitEndMin <= visitStartMin {
			visitStartMin = earliestStart
			visitEndMin = minInt(earliestStart+60, boundEndMin)
			if visitEndMin <= visitStartMin {
				visitStartMin = boundStartMin
				visitEndMin = boundEndMin
			}
		}
		visitStart := time.Date(day.Year(), day.Month(), day.Day(), visitStartMin/60, visitStartMin%60, 0, 0, vietnamLoc)
		visitEnd := time.Date(day.Year(), day.Month(), day.Day(), visitEndMin/60, visitEndMin%60, 0, 0, vietnamLoc)
		sels := make([]agenthttp.Selection, 0, len(aliases))
		for _, alias := range aliases {
			sels = append(sels, agenthttp.Selection{
				ParticipantAlias: alias,
				ItemID:           chosen.ItemID,
				Quantity:         1,
			})
		}
		stops = append(stops, agenthttp.Stop{
			PlaceID:    p.ID,
			Start:      visitStart,
			End:        visitEnd,
			Selections: sels,
		})
	}
	return stops
}

func openDuringWindow(p places.Place, trip agenthttp.TripRequest) bool {
	dailyStart, err1 := parseStrictClock(trip.DailyStart)
	dailyEnd, err2 := parseStrictClock(trip.DailyEnd)
	if err1 != nil || err2 != nil {
		return openOnAnyDay(p, tripWeekdays(trip.Dates))
	}
	lo := dailyStart.Hour()*60 + dailyStart.Minute()
	hi := dailyEnd.Hour()*60 + dailyEnd.Minute()
	for _, wd := range tripWeekdays(trip.Dates) {
		s, e := pickOpenSlot(p, wd, lo, hi)
		if e-s >= 30 {
			return true
		}
	}
	return false
}

func pickOpenSlot(p places.Place, weekday string, earliestStart, latestEnd int) (int, int) {
	for _, iv := range p.OpeningHours[weekday] {
		openMin, ok1 := parseExtendedMinutes(iv[0])
		closeMin, ok2 := parseExtendedMinutes(iv[1])
		if !ok1 || !ok2 || closeMin <= openMin {
			continue
		}
		if closeMin > 1440 {
			closeMin = 1440
		}
		s := maxInt(openMin, earliestStart)
		e := minInt(closeMin, latestEnd)
		if e-s >= 30 {
			if e-s > 60 {
				e = s + 60
			}
			return s, e
		}
	}
	return 0, 0
}

func parseExtendedMinutes(s string) (int, bool) {
	if len(s) != 5 || s[2] != ':' {
		return 0, false
	}
	h := int(s[0]-'0')*10 + int(s[1]-'0')
	m := int(s[3]-'0')*10 + int(s[4]-'0')
	if s[0] < '0' || s[0] > '9' || s[1] < '0' || s[1] > '9' || s[3] < '0' || s[3] > '9' || s[4] < '0' || s[4] > '9' {
		return 0, false
	}
	if h < 0 || h > 47 || m < 0 || m > 59 {
		return 0, false
	}
	return h*60 + m, true
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}

func pickCheapestValidItem(p places.Place, items []places.MenuItem) places.MenuItem {
	needTicket := p.TicketPriceVND != nil && *p.TicketPriceVND > 0
	best := items[0]
	bestSet := false
	for _, it := range items {
		if needTicket && it.Kind != "ticket" {
			continue
		}
		if !bestSet || itemPrice(it) < itemPrice(best) {
			best = it
			bestSet = true
		}
	}
	return best
}

func itemPrice(it places.MenuItem) int {
	if it.PriceVND == nil {
		return 0
	}
	return *it.PriceVND
}

func estimateFallbackCost(stops []agenthttp.Stop, menus map[string][]places.MenuItem) (map[string]int64, int64) {
	member := make(map[string]int64)
	var total int64
	for _, s := range stops {
		priceByID := make(map[string]int64)
		for _, it := range menus[s.PlaceID] {
			priceByID[it.ItemID] = int64(itemPrice(it))
		}
		for _, sel := range s.Selections {
			cost := priceByID[sel.ItemID] * sel.Quantity
			member[sel.ParticipantAlias] += cost
			total += cost
		}
	}
	return member, total
}

func tripWeekdays(dates []string) []string {
	out := make([]string, 0, len(dates))
	for _, d := range dates {
		t, err := time.Parse("2006-01-02", d)
		if err != nil {
			continue
		}
		out = append(out, strings.ToLower(t.Weekday().String()[:3]))
	}
	return out
}

func openOnAnyDay(p places.Place, weekdays []string) bool {
	if len(weekdays) == 0 {
		return true
	}
	for _, w := range weekdays {
		if len(p.OpeningHours[w]) > 0 {
			return true
		}
	}
	return false
}

func nonNilStrings(in []string) []string {
	if in == nil {
		return []string{}
	}
	return append([]string(nil), in...)
}

func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}

// likelyFreeEntry reports places with no ticket in categories whose menu usually has a
// free entry item. Only an ordering hint: the cost is still worked out from the menu.
func likelyFreeEntry(p places.Place) bool {
	if p.TicketPriceVND == nil || *p.TicketPriceVND != 0 {
		return false
	}
	switch p.Category {
	case "landmark", "religious_site", "park_nature", "market":
		return true
	}
	return false
}
