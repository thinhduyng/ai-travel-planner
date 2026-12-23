// Package profilehttp exposes authenticated profile and preference endpoints.
package profilehttp

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"

	"github.com/thinhduyng/ai-travel-planner/api/internal/accounts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/profiles"
)

type meResponse struct {
	ID        string   `json:"id"`
	Role      string   `json:"role"`
	Interests []string `json:"interests"`
}

func toMeResponse(ctx context.Context, profile profiles.Profile) meResponse {
	role := string(authhttp.Role(ctx))
	if role == "" {
		role = string(accounts.RoleMember)
	}
	return meResponse{
		ID:        profile.ID,
		Role:      role,
		Interests: profile.Interests,
	}
}

// Store reads and replaces session-owned profile interests.
type Store interface {
	Get(ctx context.Context, accountID string) (profiles.Profile, error)
	ReplaceInterests(ctx context.Context, accountID string, interests []string) (profiles.Profile, error)
}

// Handler serves profile endpoints using the authenticated session actor.
type Handler struct {
	store Store
}

// New creates a profile HTTP handler.
func New(store Store) *Handler {
	return &Handler{store: store}
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"error": map[string]any{"code": code, "message": message, "details": []string{}},
	})
}

// Me returns the profile belonging to the authenticated session.
func (h *Handler) Me(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method_not_allowed", "Method not allowed")
		return
	}
	actor := authhttp.Actor(r.Context())
	if actor == "" {
		writeError(w, http.StatusUnauthorized, "unauthorized", "Authentication required")
		return
	}
	profile, err := h.store.Get(r.Context(), actor)
	if err != nil {
		slog.ErrorContext(r.Context(), "profile read failed", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "Internal error")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(toMeResponse(r.Context(), profile))
}

// UpdateProfile replaces interests for the authenticated session actor.
func (h *Handler) UpdateProfile(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPut {
		writeError(w, http.StatusMethodNotAllowed, "method_not_allowed", "Method not allowed")
		return
	}
	actor := authhttp.Actor(r.Context())
	if actor == "" {
		writeError(w, http.StatusUnauthorized, "unauthorized", "Authentication required")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	var input struct {
		Interests *[]string `json:"interests"`
	}
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&input); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid request")
		return
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid request")
		return
	}
	if input.Interests == nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid interests")
		return
	}
	profile, err := h.store.ReplaceInterests(r.Context(), actor, *input.Interests)
	if errors.Is(err, profiles.ErrInvalidInterests) {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid interests")
		return
	}
	if err != nil {
		slog.ErrorContext(r.Context(), "profile update failed", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "Internal error")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(toMeResponse(r.Context(), profile))
}
