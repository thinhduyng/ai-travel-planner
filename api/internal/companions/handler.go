package companions

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"

	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
)

// Handler serves companion endpoints.
type Handler struct{ store Store }

// NewHandler creates a companion handler.
func NewHandler(store Store) *Handler { return &Handler{store: store} }

// Register adds companion routes to mux.
func (h *Handler) Register(mux *http.ServeMux, auth *authhttp.Handler) {
	if h == nil || auth == nil {
		return
	}
	mux.Handle("GET /v1/me/companion-opt-in", auth.Require(http.HandlerFunc(h.GetOptIn)))
	mux.Handle("POST /v1/me/companion-opt-in", auth.Require(http.HandlerFunc(h.OptIn)))
	mux.Handle("GET /v1/companions", auth.Require(http.HandlerFunc(h.List)))
	mux.Handle("POST /v1/companions/{alias}/block", auth.Require(http.HandlerFunc(h.Block)))
	mux.Handle("POST /v1/companions/{alias}/report", auth.Require(http.HandlerFunc(h.Report)))
}

// GetOptIn returns the authenticated actor's companion opt-in state.
func (h *Handler) GetOptIn(w http.ResponseWriter, r *http.Request) {
	optedIn, err := h.store.GetOptIn(r.Context(), authhttp.Actor(r.Context()))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Internal error")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"opted_in": optedIn})
}

// OptIn updates the authenticated actor's companion opt-in state.
func (h *Handler) OptIn(w http.ResponseWriter, r *http.Request) {
	var input struct {
		OptIn bool `json:"opt_in"`
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 512))
	decoder.DisallowUnknownFields()
	if decoder.Decode(&input) != nil || decoder.Decode(new(any)) != io.EOF {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid request")
		return
	}
	if err := h.store.SetOptIn(r.Context(), authhttp.Actor(r.Context()), input.OptIn); err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Internal error")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// List returns opaque candidates for an opted-in actor.
func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	candidates, err := h.store.List(r.Context(), authhttp.Actor(r.Context()))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Internal error")
		return
	}
	if candidates == nil {
		candidates = []Candidate{}
	}
	writeJSON(w, http.StatusOK, map[string]any{"companions": candidates})
}

// Block hides an opaque companion alias for the authenticated actor.
func (h *Handler) Block(w http.ResponseWriter, r *http.Request) {
	alias := strings.TrimSpace(r.PathValue("alias"))
	if alias == "" {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid companion alias")
		return
	}
	if err := h.store.Block(r.Context(), authhttp.Actor(r.Context()), alias); err != nil {
		if errors.Is(err, ErrNotFound) {
			writeError(w, http.StatusNotFound, "not_found", "Companion not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "internal_error", "Internal error")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// Report records a safety report against an opaque companion alias.
func (h *Handler) Report(w http.ResponseWriter, r *http.Request) {
	alias := strings.TrimSpace(r.PathValue("alias"))
	var input struct {
		Reason string `json:"reason"`
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048))
	decoder.DisallowUnknownFields()
	if decoder.Decode(&input) != nil || decoder.Decode(new(any)) != io.EOF {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid report")
		return
	}
	reason := strings.TrimSpace(input.Reason)
	if alias == "" || reason == "" || len(reason) > 500 {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid report")
		return
	}
	report, err := h.store.Report(r.Context(), authhttp.Actor(r.Context()), alias, reason)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			writeError(w, http.StatusNotFound, "not_found", "Companion not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "internal_error", "Internal error")
		return
	}
	writeJSON(w, http.StatusCreated, report)
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]any{"error": map[string]any{"code": code, "message": message, "details": []any{}}})
}
