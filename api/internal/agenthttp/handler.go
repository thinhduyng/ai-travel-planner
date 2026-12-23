// Package agenthttp defines the authenticated HTTP boundary for agent runs.
package agenthttp

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"sort"

	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/drafts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/groups"
	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
	"github.com/thinhduyng/ai-travel-planner/api/internal/planvalidation"
	"github.com/thinhduyng/ai-travel-planner/api/internal/telemetry"
)

const requestLimit = 16 * 1024

// Handler authorizes generation calls and persists their private draft results.
type Handler struct {
	groups        GroupStore
	drafts        DraftStore
	profiles      ProfileReader
	catalog       Catalog
	matrix        Matrix
	validator     Validator
	weather       WeatherProvider
	calculateCost CostCalculator
	runner        Runner
	telemetry     TelemetrySink
}

type telemetryRun struct {
	sink  TelemetrySink
	event TelemetryEvent
}

func (h *Handler) startTelemetry(ctx context.Context, w http.ResponseWriter, operation string) (*telemetryRun, context.Context, error) {
	id, err := randomID()
	if err != nil {
		return nil, nil, err
	}
	w.Header().Set("X-Run-ID", id)
	ctx = telemetry.WithRunID(withRunID(ctx, id), id)
	run := &telemetryRun{
		sink:  h.telemetry,
		event: TelemetryEvent{Event: "agent_run_finished", RunID: id, Operation: operation, Status: "failure"},
	}
	if run.sink != nil {
		run.sink.Record(ctx, TelemetryEvent{Event: "agent_run_started", RunID: id, Operation: operation, Status: "started"})
	}
	return run, ctx, nil
}

func (r *telemetryRun) finish(ctx context.Context, meta RunMeta, err error) {
	if r == nil || r.sink == nil {
		return
	}
	if len(meta.ToolSteps) > 0 {
		for _, step := range meta.ToolSteps {
			valid := step.StructureValid
			r.sink.Record(ctx, TelemetryEvent{
				Event:          "agent_tool_call",
				RunID:          r.event.RunID,
				Operation:      step.Name,
				Status:         "completed",
				Duration:       step.Duration,
				StructureValid: &valid,
			})
		}
	} else {
		for _, tool := range meta.ToolNames {
			valid := true
			r.sink.Record(ctx, TelemetryEvent{
				Event:          "agent_tool_call",
				RunID:          r.event.RunID,
				Operation:      tool,
				Status:         "completed",
				StructureValid: &valid,
			})
		}
	}
	costUSD := estimateCostUSD(meta.PromptTokens, meta.OutputTokens)
	if meta.PromptTokens > 0 || meta.OutputTokens > 0 {
		r.sink.Record(ctx, TelemetryEvent{
			Event:        "agent_model_call",
			RunID:        r.event.RunID,
			Operation:    r.event.Operation,
			Status:       "completed",
			Model:        meta.Model,
			PromptTokens: meta.PromptTokens,
			OutputTokens: meta.OutputTokens,
			CostUSD:      costUSD,
		})
	}
	if meta.RepairRounds > 0 {
		r.sink.Record(ctx, TelemetryEvent{
			Event:        "agent_repair",
			RunID:        r.event.RunID,
			Operation:    r.event.Operation,
			Status:       "completed",
			RepairRounds: meta.RepairRounds,
		})
	}
	r.event.Model = meta.Model
	r.event.Duration = meta.Elapsed
	r.event.ToolCalls = meta.ToolCalls
	if r.event.ToolCalls == 0 && len(meta.ToolSteps) > 0 {
		r.event.ToolCalls = len(meta.ToolSteps)
	}
	r.event.RepairRounds = meta.RepairRounds
	r.event.LimitHit = meta.LimitHit
	r.event.PromptTokens = meta.PromptTokens
	r.event.OutputTokens = meta.OutputTokens
	r.event.CostUSD = costUSD
	if err == nil {
		r.event.Status = "success"
	} else {
		r.event.ErrorClass = boundedErrorClass(err)
	}
	r.sink.Record(ctx, r.event)
}

// NewHandler creates an agent HTTP handler with trusted backend dependencies.
func NewHandler(groupStore GroupStore, draftStore DraftStore, profileStore ProfileReader, catalog Catalog, matrix Matrix, validator Validator, weatherProvider WeatherProvider, calculateCost CostCalculator, runner Runner) *Handler {
	return &Handler{
		groups:        groupStore,
		drafts:        draftStore,
		profiles:      profileStore,
		catalog:       catalog,
		matrix:        matrix,
		validator:     validator,
		weather:       weatherProvider,
		calculateCost: calculateCost,
		runner:        runner,
		telemetry:     SlogTelemetrySink{},
	}
}

func agentError(w http.ResponseWriter, status int, code, message string) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"error": map[string]any{"code": code, "message": message, "details": []string{}},
	})
}

func decodeRequest(w http.ResponseWriter, r *http.Request, destination any) error {
	r.Body = http.MaxBytesReader(w, r.Body, requestLimit)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(destination); err != nil {
		return err
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		return errors.New("trailing JSON")
	}
	return nil
}

type draftResponse struct {
	drafts.Draft
	Warning string `json:"warning,omitempty"`
}

func (h *Handler) runCandidates(ctx context.Context, run CandidateRun, tools Tools) (CandidateOutcome, RunMeta, error) {
	if observed, ok := h.runner.(ObservedRunner); ok {
		return observed.ProposeCandidatesObserved(ctx, run, tools)
	}
	if detailed, ok := h.runner.(DetailedRunner); ok {
		outcome, err := detailed.ProposeCandidatesDetailed(ctx, run, tools)
		return outcome, RunMeta{}, err
	}
	candidates, err := h.runner.ProposeCandidates(ctx, run, tools)
	return CandidateOutcome{Candidates: candidates}, RunMeta{}, err
}

func (h *Handler) runSchedule(ctx context.Context, run ScheduleRun, tools Tools) (ScheduleOutcome, RunMeta, error) {
	if observed, ok := h.runner.(ObservedRunner); ok {
		return observed.GenerateScheduleObserved(ctx, run, tools)
	}
	if detailed, ok := h.runner.(DetailedRunner); ok {
		outcome, err := detailed.GenerateScheduleDetailed(ctx, run, tools)
		return outcome, RunMeta{}, err
	}
	stops, err := h.runner.GenerateSchedule(ctx, run, tools)
	return ScheduleOutcome{Stops: stops}, RunMeta{}, err
}

// Candidates creates a private candidate draft for an authorized group member.
func (h *Handler) Candidates(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		agentError(w, http.StatusMethodNotAllowed, "method_not_allowed", "Method not allowed")
		return
	}
	actor := authhttp.Actor(r.Context())
	groupID := r.PathValue("group_id")
	if actor == "" {
		agentError(w, http.StatusUnauthorized, "unauthorized", "Authentication required")
		return
	}
	if groupID == "" {
		agentError(w, http.StatusBadRequest, "invalid_request", "Invalid request")
		return
	}
	group, err := h.groups.Get(r.Context(), groupID, actor)
	if err != nil {
		h.writeGroupError(w, err)
		return
	}
	if h.runner == nil {
		agentError(w, http.StatusServiceUnavailable, "agent_unavailable", "Agent is unavailable")
		return
	}
	var input struct {
		Trip TripRequest `json:"trip"`
	}
	if err := decodeRequest(w, r, &input); err != nil || validateTrip(input.Trip, h.catalog) != nil {
		agentError(w, http.StatusBadRequest, "invalid_request", "Invalid trip request")
		return
	}
	groupContext, tools, err := h.scope(group, nil, nil)
	if err != nil {
		slog.ErrorContext(r.Context(), "agent context creation failed", "error", err)
		agentError(w, http.StatusInternalServerError, "internal_error", "Internal error")
		return
	}
	telemetry, runCtx, err := h.startTelemetry(r.Context(), w, "candidates")
	if err != nil {
		slog.ErrorContext(r.Context(), "agent run ID generation failed", "error", err)
		agentError(w, http.StatusInternalServerError, "internal_error", "Internal error")
		return
	}
	outcome, meta, err := h.runCandidates(runCtx, CandidateRun{Trip: input.Trip, Group: groupContext}, tools)
	if len(meta.ToolSteps) == 0 {
		meta.ToolSteps = tools.Steps()
	}
	telemetry.finish(runCtx, meta, err)
	if err != nil {
		slog.ErrorContext(r.Context(), "agent candidate generation failed", "error", err)
		agentError(w, http.StatusBadGateway, "agent_error", "Candidate generation failed")
		return
	}
	if !h.validCandidates(outcome.Candidates) {
		agentError(w, http.StatusBadGateway, "agent_error", "Agent returned invalid candidates")
		return
	}
	id, err := randomID()
	if err != nil {
		slog.ErrorContext(r.Context(), "agent draft ID generation failed", "error", err)
		agentError(w, http.StatusInternalServerError, "internal_error", "Internal error")
		return
	}
	draft, err := h.drafts.Create(runCtx, id, groupID, actor, outcome.Candidates)
	if err != nil {
		h.writeDraftError(w, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	_ = json.NewEncoder(w).Encode(draftResponse{Draft: draft, Warning: outcome.Warning})
}

// GenerateSchedule updates a confirmed private draft without publishing it.
func (h *Handler) GenerateSchedule(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		agentError(w, http.StatusMethodNotAllowed, "method_not_allowed", "Method not allowed")
		return
	}
	actor := authhttp.Actor(r.Context())
	draftID := r.PathValue("draft_id")
	if actor == "" {
		agentError(w, http.StatusUnauthorized, "unauthorized", "Authentication required")
		return
	}
	if draftID == "" {
		agentError(w, http.StatusBadRequest, "invalid_request", "Invalid request")
		return
	}
	draft, err := h.drafts.Get(r.Context(), draftID, actor)
	if err != nil {
		h.writeDraftError(w, err)
		return
	}
	if h.runner == nil {
		agentError(w, http.StatusServiceUnavailable, "agent_unavailable", "Agent is unavailable")
		return
	}
	var input struct {
		Version int64       `json:"version"`
		Trip    TripRequest `json:"trip"`
	}
	if err := decodeRequest(w, r, &input); err != nil {
		agentError(w, http.StatusBadRequest, "invalid_request", "Invalid request")
		return
	}
	if input.Version <= 0 || draft.State != "schedule_pending" || draft.Version != input.Version {
		agentError(w, http.StatusConflict, "conflict", "Draft state or version changed")
		return
	}
	if err := validateTrip(input.Trip, h.catalog); err != nil {
		agentError(w, http.StatusBadRequest, "invalid_request", "Invalid trip request")
		return
	}
	group, err := h.groups.Get(r.Context(), draft.GroupID, actor)
	if err != nil {
		h.writeGroupError(w, err)
		return
	}
	groupContext, tools, err := h.scope(group, draft.Pinned, draft.Removed)
	if err != nil {
		slog.ErrorContext(r.Context(), "agent context creation failed", "error", err)
		agentError(w, http.StatusInternalServerError, "internal_error", "Internal error")
		return
	}
	telemetry, runCtx, err := h.startTelemetry(r.Context(), w, "schedule")
	if err != nil {
		slog.ErrorContext(r.Context(), "agent run ID generation failed", "error", err)
		agentError(w, http.StatusInternalServerError, "internal_error", "Internal error")
		return
	}
	outcome, meta, err := h.runSchedule(runCtx, ScheduleRun{
		Trip:       input.Trip,
		Group:      groupContext,
		Candidates: append([]string(nil), draft.Candidates...),
		Pinned:     append([]string(nil), draft.Pinned...),
		Removed:    append([]string(nil), draft.Removed...),
	}, tools)
	if len(meta.ToolSteps) == 0 {
		meta.ToolSteps = tools.Steps()
	}
	telemetry.finish(runCtx, meta, err)
	if err != nil {
		slog.ErrorContext(r.Context(), "agent schedule generation failed", "error", err)
		agentError(w, http.StatusBadGateway, "agent_error", "Schedule generation failed")
		return
	}
	stops, err := h.mapSchedule(outcome.Stops, tools, draft, input.Trip)
	if err != nil {
		agentError(w, http.StatusBadGateway, "agent_error", "Agent returned an invalid schedule")
		return
	}
	updated, err := h.drafts.Update(runCtx, draftID, actor, input.Version, stops)
	if err != nil {
		h.writeDraftError(w, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(draftResponse{Draft: updated, Warning: outcome.Warning})
}

func (h *Handler) scope(group groups.Group, pinned, removed []string) (GroupContext, *scopedTools, error) {
	if len(group.Members) == 0 {
		return GroupContext{}, nil, errors.New("group has no members")
	}
	ids := make([]string, 0, len(group.Members))
	for id := range group.Members {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	aliases := make(map[string]string, len(ids))
	reverse := make(map[string]string, len(ids))
	result := GroupContext{CapVND: group.CapVND, Participants: make([]Participant, 0, len(ids))}
	for _, id := range ids {
		alias, err := randomAlias()
		if err != nil {
			return GroupContext{}, nil, err
		}
		aliases[alias] = id
		reverse[id] = alias
		var capVND *int64
		if value := group.Members[id]; value != nil {
			capCopy := *value
			capVND = &capCopy
		}
		result.Participants = append(result.Participants, Participant{Alias: alias, CapVND: capVND})
	}
	return result, &scopedTools{
		profiles:      h.profiles,
		catalog:       h.catalog,
		matrix:        h.matrix,
		validator:     h.validator,
		weather:       h.weather,
		calculateCost: h.calculateCost,
		group:         group,
		aliases:       aliases,
		reverse:       reverse,
		pinned:        append([]string(nil), pinned...),
		removed:       append([]string(nil), removed...),
	}, nil
}

func (h *Handler) validCandidates(candidates []string) bool {
	if len(candidates) < 8 || len(candidates) > 12 {
		return false
	}
	eligible := make(map[string]bool)
	for _, place := range h.catalog.Candidates(places.Filter{}) {
		eligible[place.ID] = true
	}
	seen := make(map[string]bool, len(candidates))
	for _, id := range candidates {
		if !eligible[id] || seen[id] || !h.validator.ValidCandidate(id) {
			return false
		}
		seen[id] = true
	}
	return true
}

func (h *Handler) mapSchedule(schedule []Stop, tools *scopedTools, draft drafts.Draft, trip TripRequest) ([]planvalidation.Stop, error) {
	if len(schedule) == 0 || len(schedule) > 100 {
		return nil, ErrToolUnavailable
	}
	if !scheduleWithinTrip(schedule, trip) {
		return nil, ErrToolUnavailable
	}
	allowed := make(map[string]bool, len(draft.Candidates))
	for _, id := range draft.Candidates {
		allowed[id] = true
	}
	for _, id := range draft.Removed {
		delete(allowed, id)
	}
	result := make([]planvalidation.Stop, len(schedule))
	for i, stop := range schedule {
		if !allowed[stop.PlaceID] {
			return nil, ErrToolUnavailable
		}
		result[i] = planvalidation.Stop{PlaceID: stop.PlaceID, Start: stop.Start, End: stop.End}
		result[i].Selections = make([]planvalidation.Selection, len(stop.Selections))
		for j, selection := range stop.Selections {
			accountID, ok := tools.aliases[selection.ParticipantAlias]
			if !ok {
				return nil, ErrUnknownParticipant
			}
			if _, member := tools.group.Members[accountID]; !member {
				return nil, ErrUnknownParticipant
			}
			result[i].Selections[j] = planvalidation.Selection{
				MemberID: accountID,
				ItemID:   selection.ItemID,
				Quantity: selection.Quantity,
			}
		}
	}
	return result, nil
}

func (h *Handler) writeGroupError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, groups.ErrForbidden):
		agentError(w, http.StatusForbidden, "forbidden", "Forbidden")
	case errors.Is(err, groups.ErrNotFound):
		agentError(w, http.StatusNotFound, "not_found", "Not found")
	default:
		slog.Error("agent group lookup failed", "error", err)
		agentError(w, http.StatusInternalServerError, "internal_error", "Internal error")
	}
}

func (h *Handler) writeDraftError(w http.ResponseWriter, err error) {
	var state interface{ SQLState() string }
	if errors.As(err, &state) && state.SQLState() == "40001" {
		err = drafts.ErrConflict
	}
	switch {
	case errors.Is(err, drafts.ErrNotFound), errors.Is(err, drafts.ErrForbidden):
		agentError(w, http.StatusNotFound, "not_found", "Not found")
	case errors.Is(err, drafts.ErrConflict):
		agentError(w, http.StatusConflict, "conflict", "Draft state or version changed")
	case errors.Is(err, drafts.ErrInvalid):
		agentError(w, http.StatusBadRequest, "invalid_request", "Invalid draft")
	default:
		slog.Error("agent draft operation failed", "error", err)
		agentError(w, http.StatusInternalServerError, "internal_error", "Internal error")
	}
}

func randomID() (string, error) {
	var value [16]byte
	if _, err := rand.Read(value[:]); err != nil {
		return "", err
	}
	return hex.EncodeToString(value[:]), nil
}

func randomAlias() (string, error) {
	var value [12]byte
	if _, err := rand.Read(value[:]); err != nil {
		return "", err
	}
	return "traveler-" + hex.EncodeToString(value[:]), nil
}
