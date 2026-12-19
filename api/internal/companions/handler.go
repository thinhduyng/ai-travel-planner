package companions

import (
	"encoding/json"
	"io"
	"net/http"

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
	mux.Handle("POST /v1/me/companion-opt-in", auth.Require(http.HandlerFunc(h.OptIn)))
	mux.Handle("GET /v1/companions", auth.Require(http.HandlerFunc(h.List)))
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

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]any{"error": map[string]any{"code": code, "message": message, "details": []any{}}})
}
