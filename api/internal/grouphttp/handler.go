// Package grouphttp exposes session-authorized group and invitation operations.
package grouphttp

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"sort"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/groups"
	"github.com/thinhduyng/ai-travel-planner/api/internal/groupstore"
)

// Handler uses the persistent repository; identities come only from sessions.
type Handler struct{ store *groupstore.Store }

// New creates a group handler.
func New(store *groupstore.Store) *Handler { return &Handler{store: store} }

// Register adds routes only when authentication is configured.
func (h *Handler) Register(mux *http.ServeMux, auth *authhttp.Handler) {
	if h == nil || auth == nil {
		return
	}
	for path, handler := range map[string]http.HandlerFunc{
		"GET /v1/groups": h.list, "POST /v1/groups": h.create, "GET /v1/groups/{group_id}": h.get,
		"PUT /v1/groups/{group_id}/cap": h.groupCap, "PUT /v1/groups/{group_id}/members/{member_id}/cap": h.personalCap,
		"POST /v1/groups/{group_id}/invites": h.invite, "POST /v1/group-invites/{token}/join": h.join,
	} {
		mux.Handle(path, auth.Require(handler))
	}
}
func respond(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
func fail(w http.ResponseWriter, status int, code, message string) {
	respond(w, status, map[string]any{"error": map[string]any{"code": code, "message": message, "details": []any{}}})
}
func problem(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, groups.ErrInvalid):
		fail(w, 400, "invalid_request", "Invalid request")
	case errors.Is(err, groups.ErrForbidden):
		fail(w, 403, "forbidden", "Forbidden")
	case errors.Is(err, groups.ErrNotFound):
		fail(w, 404, "not_found", "Not found")
	case errors.Is(err, groups.ErrExists):
		fail(w, 409, "conflict", "Conflict")
	default:
		slog.ErrorContext(r.Context(), "group operation failed")
		fail(w, 500, "internal_error", "Internal error")
	}
}
func decode(w http.ResponseWriter, r *http.Request, v any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if dec.Decode(v) != nil || dec.Decode(new(any)) != io.EOF {
		problem(w, r, groups.ErrInvalid)
		return false
	}
	return true
}
func empty(w http.ResponseWriter, r *http.Request) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	var v any
	if json.NewDecoder(r.Body).Decode(&v) != io.EOF {
		problem(w, r, groups.ErrInvalid)
		return false
	}
	return true
}
func capInput(w http.ResponseWriter, r *http.Request, group bool) (int64, bool) {
	var limit *int64
	if group {
		var v struct {
			Cap *int64 `json:"total_cap_vnd"`
		}
		if !decode(w, r, &v) {
			return 0, false
		}
		limit = v.Cap
	} else {
		var v struct {
			Cap *int64 `json:"cap_vnd"`
		}
		if !decode(w, r, &v) {
			return 0, false
		}
		limit = v.Cap
	}
	if limit == nil || *limit < 0 {
		problem(w, r, groups.ErrInvalid)
		return 0, false
	}
	return *limit, true
}

// Member preserves the distinction between an unset and a zero cap.
type Member struct {
	ID  string `json:"member_id"`
	Cap *int64 `json:"cap_vnd"`
}

// Group is the stable HTTP snapshot, independent of repository field names.
type Group struct {
	ID      string   `json:"id"`
	Cap     int64    `json:"total_cap_vnd"`
	Members []Member `json:"members"`
}

func snapshot(id string, g groups.Group) Group {
	out := Group{ID: id, Cap: g.CapVND, Members: []Member{}}
	for id, limit := range g.Members {
		out.Members = append(out.Members, Member{id, limit})
	}
	sort.Slice(out.Members, func(i, j int) bool { return out.Members[i].ID < out.Members[j].ID })
	return out
}
func (h *Handler) create(w http.ResponseWriter, r *http.Request) {
	limit, ok := capInput(w, r, true)
	if !ok {
		return
	}
	var random [16]byte
	if _, err := rand.Read(random[:]); err != nil {
		problem(w, r, err)
		return
	}
	id := hex.EncodeToString(random[:])
	actor := authhttp.Actor(r.Context())
	if err := h.store.Create(r.Context(), id, []string{actor}, limit); err != nil {
		problem(w, r, err)
		return
	}
	respond(w, 201, Group{ID: id, Cap: limit, Members: []Member{{ID: actor, Cap: nil}}})
}
func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	records, err := h.store.List(r.Context(), authhttp.Actor(r.Context()))
	if err != nil {
		problem(w, r, err)
		return
	}
	out := make([]Group, 0, len(records))
	for _, rec := range records {
		out = append(out, snapshot(rec.ID, rec.Group))
	}
	respond(w, 200, map[string]any{"groups": out})
}
func (h *Handler) get(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("group_id")
	g, err := h.store.Get(r.Context(), id, authhttp.Actor(r.Context()))
	if err != nil {
		problem(w, r, err)
		return
	}
	respond(w, 200, snapshot(id, g))
}
func (h *Handler) groupCap(w http.ResponseWriter, r *http.Request) {
	limit, ok := capInput(w, r, true)
	if !ok {
		return
	}
	if err := h.store.SetGroupCap(r.Context(), r.PathValue("group_id"), authhttp.Actor(r.Context()), limit); err != nil {
		problem(w, r, err)
		return
	}
	w.WriteHeader(204)
}
func (h *Handler) personalCap(w http.ResponseWriter, r *http.Request) {
	actor := authhttp.Actor(r.Context())
	if actor != r.PathValue("member_id") {
		problem(w, r, groups.ErrForbidden)
		return
	}
	limit, ok := capInput(w, r, false)
	if !ok {
		return
	}
	if err := h.store.SetPersonalCap(r.Context(), r.PathValue("group_id"), actor, actor, limit); err != nil {
		problem(w, r, err)
		return
	}
	w.WriteHeader(204)
}
func (h *Handler) invite(w http.ResponseWriter, r *http.Request) {
	if !empty(w, r) {
		return
	}
	expires := time.Now().UTC().Add(24 * time.Hour)
	token, err := h.store.CreateInvitation(r.Context(), r.PathValue("group_id"), authhttp.Actor(r.Context()), expires)
	if err != nil {
		problem(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	respond(w, 201, map[string]any{"token": token, "expires_at": expires, "redeem_path": "/v1/group-invites/" + token + "/join"})
}
func (h *Handler) join(w http.ResponseWriter, r *http.Request) {
	if !empty(w, r) {
		return
	}
	token := r.PathValue("token")
	if len(token) != 43 {
		problem(w, r, groups.ErrInvalid)
		return
	}
	id, err := h.store.RedeemInvitation(r.Context(), token, authhttp.Actor(r.Context()))
	if err != nil {
		problem(w, r, err)
		return
	}
	respond(w, 200, map[string]string{"group_id": id})
}
