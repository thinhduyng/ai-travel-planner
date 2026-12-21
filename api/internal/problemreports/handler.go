//nolint:revive // PA5 endpoint methods are documented by the route contract.
package problemreports

import (
	"encoding/hex"
	"encoding/json"
	"net/http"
	"strings"

	"github.com/thinhduyng/ai-travel-planner/api/internal/accounts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
)

type Handler struct{ store Store }

func NewHandler(store Store) *Handler { return &Handler{store: store} }

func (h *Handler) Register(mux *http.ServeMux, auth *authhttp.Handler) {
	if h == nil || auth == nil {
		return
	}
	mux.Handle("POST /v1/me/problem-reports", auth.Require(http.HandlerFunc(h.Create)))
	mux.Handle("GET /v1/me/problem-reports", auth.Require(http.HandlerFunc(h.List)))
	mux.Handle("GET /v1/admin/problem-reports", auth.RequireRole(accounts.RoleAdmin)(http.HandlerFunc(h.AdminList)))
}

func (h *Handler) Create(w http.ResponseWriter, r *http.Request) {
	var input struct {
		RunID    string `json:"run_id"`
		PlaceID  string `json:"place_id"`
		Category string `json:"category"`
		Details  string `json:"details"`
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
	decoder.DisallowUnknownFields()
	placeID := ""
	if decoder.Decode(&input) != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid problem report")
		return
	}
	placeID = strings.TrimSpace(input.PlaceID)
	if !validRunID(input.RunID) || !validCategory(input.Category) || len(placeID) > 64 || len(input.Details) > 1000 {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid problem report")
		return
	}
	report, err := h.store.Create(r.Context(), authhttp.Actor(r.Context()), input.RunID, placeID, input.Category, strings.TrimSpace(input.Details))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Internal error")
		return
	}
	writeJSON(w, http.StatusCreated, report)
}

func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	reports, err := h.store.List(r.Context(), authhttp.Actor(r.Context()))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Internal error")
		return
	}
	if reports == nil {
		reports = []Report{}
	}
	writeJSON(w, http.StatusOK, map[string]any{"reports": reports})
}

func (h *Handler) AdminList(w http.ResponseWriter, r *http.Request) {
	reports, err := h.store.ListAll(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Internal error")
		return
	}
	if reports == nil {
		reports = []Report{}
	}
	writeJSON(w, http.StatusOK, map[string]any{"reports": reports})
}

func validRunID(value string) bool {
	if len(value) != 32 {
		return false
	}
	_, err := hex.DecodeString(value)
	return err == nil
}

func validCategory(value string) bool {
	switch value {
	case "closed", "wrong_price", "too_far", "not_a_good_fit",
		"agent_error", "invalid_schedule", "wrong_place", "other":
		return true
	default:
		return false
	}
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]any{"error": map[string]any{"code": code, "message": message, "details": []any{}}})
}
