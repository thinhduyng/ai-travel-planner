package drafts

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"

	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/planvalidation"
	"github.com/thinhduyng/ai-travel-planner/api/internal/telemetry"
)

// Handler serves authenticated draft and plan requests.
type Handler struct{ store *Store }

// NewHandler creates a handler for the draft store.
func NewHandler(store *Store) *Handler { return &Handler{store: store} }

// Register registers protected routes only when authentication is configured.
func (h *Handler) Register(mux *http.ServeMux, auth *authhttp.Handler) {
	if h == nil || auth == nil {
		return
	}
	mux.Handle("POST /v1/groups/{group_id}/drafts", auth.Require(http.HandlerFunc(h.create)))
	mux.Handle("GET /v1/groups/{group_id}/drafts", auth.Require(http.HandlerFunc(h.listDrafts)))
	mux.Handle("GET /v1/drafts/{draft_id}", auth.Require(http.HandlerFunc(h.get)))
	mux.Handle("POST /v1/drafts/{draft_id}/candidates/confirm", auth.Require(http.HandlerFunc(h.confirm)))
	mux.Handle("PUT /v1/drafts/{draft_id}/schedule", auth.Require(http.HandlerFunc(h.update)))
	mux.Handle("POST /v1/drafts/{draft_id}/save", auth.Require(http.HandlerFunc(h.save)))
	mux.Handle("GET /v1/groups/{group_id}/plans", auth.Require(http.HandlerFunc(h.listPlans)))
	mux.Handle("GET /v1/groups/{group_id}/plans/{plan_id}", auth.Require(http.HandlerFunc(h.plan)))
	mux.Handle("PUT /v1/groups/{group_id}/plans/{plan_id}", auth.Require(http.HandlerFunc(h.updatePlan)))
}

func decode(w http.ResponseWriter, r *http.Request, v any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 256<<10)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if dec.Decode(v) != nil || dec.Decode(new(any)) != io.EOF {
		fail(w, 400, "invalid_request", "Invalid request", nil)
		return false
	}
	return true
}
func respond(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
func fail(w http.ResponseWriter, status int, code, message string, details any) {
	if details == nil {
		details = []any{}
	}
	respond(w, status, map[string]any{"error": map[string]any{"code": code, "message": message, "details": details}})
}
func handleError(w http.ResponseWriter, r *http.Request, err error, details any) {
	var state interface{ SQLState() string }
	if errors.As(err, &state) && state.SQLState() == "40001" {
		err = ErrConflict
	}
	switch {
	case errors.Is(err, ErrInvalid):
		fail(w, 400, "invalid_request", "Invalid request", nil)
	case errors.Is(err, ErrForbidden):
		fail(w, 403, "forbidden", "Forbidden", nil)
	case errors.Is(err, ErrNotFound):
		fail(w, 404, "not_found", "Not found", nil)
	case errors.Is(err, ErrConflict):
		fail(w, 409, "conflict", "Conflict", nil)
	case errors.Is(err, ErrValidation):
		fail(w, 422, "validation_failed", "Validation failed", details)
	default:
		slog.ErrorContext(r.Context(), "draft operation failed", "error", err)
		fail(w, 500, "internal_error", "Internal error", nil)
	}
}
func (h *Handler) create(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Candidates []string `json:"candidate_place_ids"`
	}
	if !decode(w, r, &in) {
		return
	}
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		handleError(w, r, err, nil)
		return
	}
	runID, err := telemetry.NewRunID()
	if err != nil {
		handleError(w, r, err, nil)
		return
	}
	w.Header().Set("X-Run-ID", runID)
	ctx := telemetry.WithRunID(r.Context(), runID)
	d, err := h.store.Create(ctx, hex.EncodeToString(b[:]), r.PathValue("group_id"), authhttp.Actor(r.Context()), in.Candidates)
	if err != nil {
		handleError(w, r, err, nil)
		return
	}
	respond(w, 201, d)
}
func (h *Handler) get(w http.ResponseWriter, r *http.Request) {
	d, err := h.store.Get(r.Context(), r.PathValue("draft_id"), authhttp.Actor(r.Context()))
	if err != nil {
		handleError(w, r, err, nil)
		return
	}
	respond(w, 200, d)
}
func (h *Handler) confirm(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Version int64    `json:"version"`
		Pinned  []string `json:"pinned_place_ids"`
		Removed []string `json:"removed_place_ids"`
	}
	if !decode(w, r, &in) {
		return
	}
	if in.Version <= 0 {
		fail(w, 400, "invalid_request", "Invalid request", nil)
		return
	}
	d, err := h.store.Confirm(r.Context(), r.PathValue("draft_id"), authhttp.Actor(r.Context()), in.Version, in.Pinned, in.Removed)
	if err != nil {
		handleError(w, r, err, nil)
		return
	}
	respond(w, 200, d)
}
func (h *Handler) update(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Version int64                 `json:"version"`
		Stops   []planvalidation.Stop `json:"stops"`
	}
	if !decode(w, r, &in) {
		return
	}
	if in.Version <= 0 || len(in.Stops) > 100 {
		fail(w, 400, "invalid_request", "Invalid request", nil)
		return
	}
	d, err := h.store.Update(r.Context(), r.PathValue("draft_id"), authhttp.Actor(r.Context()), in.Version, in.Stops)
	if err != nil {
		handleError(w, r, err, nil)
		return
	}
	respond(w, 200, d)
}
func (h *Handler) save(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Version int64 `json:"version"`
	}
	if !decode(w, r, &in) {
		return
	}
	if in.Version <= 0 {
		fail(w, 400, "invalid_request", "Invalid request", nil)
		return
	}
	runID, err := telemetry.NewRunID()
	if err != nil {
		handleError(w, r, err, nil)
		return
	}
	w.Header().Set("X-Run-ID", runID)
	ctx := telemetry.WithRunID(r.Context(), runID)
	p, result, err := h.store.Save(ctx, r.PathValue("draft_id"), authhttp.Actor(r.Context()), in.Version)
	if err != nil {
		handleError(w, r, err, result.Violations)
		return
	}
	respond(w, 200, p)
}
func (h *Handler) updatePlan(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Version int64                 `json:"version"`
		Stops   []planvalidation.Stop `json:"stops"`
	}
	if !decode(w, r, &in) {
		return
	}
	if in.Version <= 0 || len(in.Stops) > 100 {
		fail(w, 400, "invalid_request", "Invalid request", nil)
		return
	}
	p, result, err := h.store.UpdatePlan(
		r.Context(),
		r.PathValue("group_id"),
		r.PathValue("plan_id"),
		authhttp.Actor(r.Context()),
		in.Version,
		in.Stops,
	)
	if err != nil {
		handleError(w, r, err, result.Violations)
		return
	}
	respond(w, 200, p)
}

func (h *Handler) plan(w http.ResponseWriter, r *http.Request) {
	p, err := h.store.GetPlan(r.Context(), r.PathValue("group_id"), r.PathValue("plan_id"), authhttp.Actor(r.Context()))
	if err != nil {
		handleError(w, r, err, nil)
		return
	}
	respond(w, 200, p)
}
func (h *Handler) listPlans(w http.ResponseWriter, r *http.Request) {
	plans, err := h.store.ListPlans(r.Context(), r.PathValue("group_id"), authhttp.Actor(r.Context()))
	if err != nil {
		handleError(w, r, err, nil)
		return
	}
	respond(w, 200, map[string]any{"plans": plans})
}
func (h *Handler) listDrafts(w http.ResponseWriter, r *http.Request) {
	list, err := h.store.ListDrafts(r.Context(), r.PathValue("group_id"), authhttp.Actor(r.Context()))
	if err != nil {
		handleError(w, r, err, nil)
		return
	}
	respond(w, 200, map[string]any{"drafts": list})
}
