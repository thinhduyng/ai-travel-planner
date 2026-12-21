package posts

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"

	"github.com/thinhduyng/ai-travel-planner/api/internal/accounts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
)

// Handler serves post and interaction endpoints.
type Handler struct{ store Store }

// NewHandler creates a post handler.
func NewHandler(store Store) *Handler { return &Handler{store: store} }

// Register adds post routes to mux.
func (h *Handler) Register(mux *http.ServeMux, auth *authhttp.Handler) {
	if h == nil || auth == nil {
		return
	}
	mux.Handle("POST /v1/posts", auth.Require(http.HandlerFunc(h.Create)))
	mux.Handle("GET /v1/feed", auth.Require(http.HandlerFunc(h.Feed)))
	mux.Handle("POST /v1/posts/{post_id}/like", auth.Require(http.HandlerFunc(h.Like)))
	mux.Handle("POST /v1/posts/{post_id}/comments", auth.Require(http.HandlerFunc(h.Comment)))
	mux.Handle("GET /v1/posts/{post_id}/comments", auth.Require(http.HandlerFunc(h.Comments)))
	mux.Handle("GET /v1/admin/posts/pending", auth.RequireRole(accounts.RoleAdmin)(http.HandlerFunc(h.Pending)))
	mux.Handle("POST /v1/admin/posts/{post_id}/approve", auth.RequireRole(accounts.RoleAdmin)(http.HandlerFunc(h.Approve)))
}

// Create adds a member moment or business promotion.
func (h *Handler) Create(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Kind Kind   `json:"kind"`
		Text string `json:"text"`
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
	dec.DisallowUnknownFields()
	if dec.Decode(&input) != nil || dec.Decode(new(any)) != io.EOF || input.Text == "" || len(input.Text) > 1000 {
		writeError(w, 400, "invalid_request", "Invalid post")
		return
	}
	role := authhttp.Role(r.Context())
	if input.Kind == KindMoment && role != accounts.RoleMember {
		writeError(w, 403, "forbidden", "Insufficient role")
		return
	}
	if input.Kind == KindPromotion && role != accounts.RoleBusiness {
		writeError(w, 403, "forbidden", "Insufficient role")
		return
	}
	if input.Kind != KindMoment && input.Kind != KindPromotion {
		writeError(w, 400, "invalid_request", "Invalid post")
		return
	}
	post, err := h.store.Create(r.Context(), authhttp.Actor(r.Context()), input.Kind, input.Text)
	if err != nil {
		writeError(w, 500, "internal_error", "Internal error")
		return
	}
	writeJSON(w, 201, post)
}

// Feed returns approved posts.
func (h *Handler) Feed(w http.ResponseWriter, r *http.Request) {
	posts, err := h.store.Feed(r.Context(), authhttp.Actor(r.Context()))
	if err != nil {
		writeError(w, 500, "internal_error", "Internal error")
		return
	}
	if posts == nil {
		posts = []Post{}
	}
	writeJSON(w, 200, map[string]any{"posts": posts})
}

// Pending returns pending promotional posts for admin review.
func (h *Handler) Pending(w http.ResponseWriter, r *http.Request) {
	posts, err := h.store.ListPending(r.Context())
	if err != nil {
		writeError(w, 500, "internal_error", "Internal error")
		return
	}
	if posts == nil {
		posts = []Post{}
	}
	writeJSON(w, 200, map[string]any{"posts": posts})
}

// Approve publishes a pending promotion as an administrator.
func (h *Handler) Approve(w http.ResponseWriter, r *http.Request) {
	if err := h.store.Approve(r.Context(), r.PathValue("post_id")); err != nil {
		if errors.Is(err, ErrNotFound) {
			writeError(w, 404, "not_found", "Post not found")
			return
		}
		writeError(w, 500, "internal_error", "Internal error")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// Like toggles the authenticated actor's post like.
func (h *Handler) Like(w http.ResponseWriter, r *http.Request) {
	if err := h.store.ToggleLike(r.Context(), authhttp.Actor(r.Context()), r.PathValue("post_id")); err != nil {
		if errors.Is(err, ErrNotFound) {
			writeError(w, 404, "not_found", "Post not found")
			return
		}
		writeError(w, 500, "internal_error", "Internal error")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// Comment adds a bounded comment to an approved post.
func (h *Handler) Comment(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Text string `json:"text"`
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048))
	dec.DisallowUnknownFields()
	if dec.Decode(&input) != nil || dec.Decode(new(any)) != io.EOF || input.Text == "" || len(input.Text) > 500 {
		writeError(w, 400, "invalid_request", "Invalid comment")
		return
	}
	comment, err := h.store.CreateComment(r.Context(), authhttp.Actor(r.Context()), r.PathValue("post_id"), input.Text)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			writeError(w, 404, "not_found", "Post not found")
			return
		}
		writeError(w, 500, "internal_error", "Internal error")
		return
	}
	writeJSON(w, 201, comment)
}

// Comments lists comments for an approved post.
func (h *Handler) Comments(w http.ResponseWriter, r *http.Request) {
	comments, err := h.store.Comments(r.Context(), r.PathValue("post_id"))
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			writeError(w, 404, "not_found", "Post not found")
			return
		}
		writeError(w, 500, "internal_error", "Internal error")
		return
	}
	if comments == nil {
		comments = []Comment{}
	}
	writeJSON(w, 200, map[string]any{"comments": comments})
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]any{"error": map[string]any{"code": code, "message": message, "details": []any{}}})
}
