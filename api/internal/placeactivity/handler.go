//nolint:revive // PA5 endpoint methods are documented by the route contract.
package placeactivity

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"

	"github.com/thinhduyng/ai-travel-planner/api/internal/accounts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
)

type catalog interface {
	Place(string) (places.Place, bool)
}

type Handler struct {
	store   Store
	catalog catalog
}

func NewHandler(store Store, catalogs ...catalog) *Handler {
	var placeCatalog catalog
	if len(catalogs) > 0 {
		placeCatalog = catalogs[0]
	}
	return &Handler{store: store, catalog: placeCatalog}
}

func (h *Handler) Register(mux *http.ServeMux, auth *authhttp.Handler) {
	if h == nil || auth == nil {
		return
	}
	mux.Handle("GET /v1/me/want-to-go", auth.Require(http.HandlerFunc(h.listWantToGo)))
	mux.Handle("POST /v1/me/want-to-go/{place_id}", auth.Require(http.HandlerFunc(h.addWantToGo)))
	mux.Handle("GET /v1/me/check-ins", auth.Require(http.HandlerFunc(h.listCheckIns)))
	mux.Handle("POST /v1/me/check-ins/{place_id}", auth.Require(http.HandlerFunc(h.addCheckIn)))
	mux.Handle("GET /v1/me/visit-map", auth.Require(http.HandlerFunc(h.VisitMap)))
	mux.Handle("GET /v1/places/{place_id}/reviews", auth.Require(http.HandlerFunc(h.listReviews)))
	mux.Handle("POST /v1/places/{place_id}/reviews", auth.Require(http.HandlerFunc(h.addReview)))
	mux.Handle("DELETE /v1/admin/reviews/{review_id}", auth.RequireRole(accounts.RoleAdmin)(http.HandlerFunc(h.deleteReview)))
}

func (h *Handler) deleteReview(w http.ResponseWriter, r *http.Request) {
	if err := h.store.DeleteReview(r.Context(), r.PathValue("review_id")); err != nil {
		writeError(w, http.StatusNotFound, "not_found", "Review not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]any{"error": map[string]any{"code": code, "message": message, "details": []any{}}})
}

func actor(r *http.Request) string { return authhttp.Actor(r.Context()) }

func (h *Handler) validPlace(id string) bool {
	if id == "" {
		return false
	}
	if h.catalog == nil {
		return true
	}
	_, ok := h.catalog.Place(id)
	return ok
}

func (h *Handler) listWantToGo(w http.ResponseWriter, r *http.Request) {
	items, err := h.store.ListWantToGo(r.Context(), actor(r))
	if err != nil {
		writeError(w, 500, "internal_error", "Internal error")
		return
	}
	if items == nil {
		items = []WantToGo{}
	}
	writeJSON(w, 200, map[string]any{"want_to_go": items})
}

func (h *Handler) addWantToGo(w http.ResponseWriter, r *http.Request) {
	placeID := r.PathValue("place_id")
	if !h.validPlace(placeID) {
		writeError(w, 400, "invalid_request", "Invalid place")
		return
	}
	item, err := h.store.AddWantToGo(r.Context(), actor(r), placeID)
	if err != nil {
		writeError(w, 500, "internal_error", "Internal error")
		return
	}
	writeJSON(w, http.StatusCreated, item)
}

// VisitMap returns public coordinates for the actor's checked-in catalog places.
func (h *Handler) VisitMap(w http.ResponseWriter, r *http.Request) {
	checks, err := h.store.ListCheckIns(r.Context(), actor(r))
	if err != nil {
		writeError(w, 500, "internal_error", "Internal error")
		return
	}
	points := make([]map[string]any, 0, len(checks))
	for _, check := range checks {
		if h.catalog == nil {
			continue
		}
		place, ok := h.catalog.Place(check.PlaceID)
		if !ok {
			continue
		}
		points = append(points, map[string]any{
			"place_id": check.PlaceID,
			"name":     place.Name,
			"lat":      place.Lat,
			"lon":      place.Lon,
		})
	}
	writeJSON(w, 200, map[string]any{"points": points})
}

func (h *Handler) listCheckIns(w http.ResponseWriter, r *http.Request) {
	items, err := h.store.ListCheckIns(r.Context(), actor(r))
	if err != nil {
		writeError(w, 500, "internal_error", "Internal error")
		return
	}
	if items == nil {
		items = []CheckIn{}
	}
	writeJSON(w, 200, map[string]any{"check_ins": items})
}

func (h *Handler) addCheckIn(w http.ResponseWriter, r *http.Request) {
	placeID := r.PathValue("place_id")
	if !h.validPlace(placeID) {
		writeError(w, 400, "invalid_request", "Invalid place")
		return
	}
	item, err := h.store.AddCheckIn(r.Context(), actor(r), placeID)
	if err != nil {
		writeError(w, 500, "internal_error", "Internal error")
		return
	}
	writeJSON(w, http.StatusCreated, item)
}

func (h *Handler) listReviews(w http.ResponseWriter, r *http.Request) {
	items, err := h.store.ListReviews(r.Context(), r.PathValue("place_id"))
	if err != nil {
		writeError(w, 500, "internal_error", "Internal error")
		return
	}
	if items == nil {
		items = []Review{}
	}
	writeJSON(w, 200, map[string]any{"reviews": items})
}

// Review handles review creation for direct handler tests and route wiring.
func (h *Handler) Review(w http.ResponseWriter, r *http.Request) { h.addReview(w, r) }

func (h *Handler) addReview(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Stars int    `json:"stars"`
		Text  string `json:"text"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if decoder.Decode(&input) != nil || decoder.Decode(new(any)) != io.EOF || input.Stars < 1 || input.Stars > 5 {
		writeError(w, 400, "invalid_request", "Invalid review")
		return
	}
	checks, err := h.store.ListCheckIns(r.Context(), actor(r))
	if err != nil {
		writeError(w, 500, "internal_error", "Internal error")
		return
	}
	placeID := r.PathValue("place_id")
	checkedIn := false
	for _, check := range checks {
		if check.PlaceID == placeID {
			checkedIn = true
			break
		}
	}
	if !checkedIn {
		writeError(w, http.StatusForbidden, "forbidden", "Check-in required")
		return
	}
	review, err := h.store.AddReview(r.Context(), actor(r), placeID, input.Stars, input.Text)
	if err != nil {
		if errors.Is(err, ErrForbidden) {
			writeError(w, http.StatusForbidden, "forbidden", "Check-in required")
			return
		}
		writeError(w, 500, "internal_error", "Internal error")
		return
	}
	writeJSON(w, http.StatusCreated, review)
}

var ErrForbidden = errors.New("forbidden")
