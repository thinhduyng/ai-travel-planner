package posts

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/accounts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/sessions"
)

type fakePostStore struct {
	posts   []Post
	likes   int
	comment []Comment
}

func (s *fakePostStore) Create(_ context.Context, actor string, kind Kind, text string) (Post, error) {
	p := Post{ID: "post-1", ActorID: actor, Kind: kind, Text: text, Status: StatusPending}
	if kind == KindMoment {
		p.Status = StatusApproved
	}
	s.posts = append(s.posts, p)
	return p, nil
}
func (s *fakePostStore) Approve(_ context.Context, id string) error {
	for i := range s.posts {
		if s.posts[i].ID == id {
			s.posts[i].Status = StatusApproved
			return nil
		}
	}
	return ErrNotFound
}
func (s *fakePostStore) Feed(context.Context, string) ([]Post, error) {
	out := []Post{}
	for _, p := range s.posts {
		if p.Status == StatusApproved {
			p.LikeCount = s.likes
			p.CommentCount = len(s.comment)
			out = append(out, p)
		}
	}
	return out, nil
}
func (s *fakePostStore) ListPending(context.Context) ([]Post, error) {
	out := []Post{}
	for _, p := range s.posts {
		if p.Kind == KindPromotion && p.Status == StatusPending {
			out = append(out, p)
		}
	}
	return out, nil
}
func (s *fakePostStore) ToggleLike(_ context.Context, _, postID string) error {
	for _, post := range s.posts {
		if post.ID == postID && post.Status == StatusApproved {
			if s.likes == 0 {
				s.likes = 1
			} else {
				s.likes = 0
			}
			return nil
		}
	}
	return ErrNotFound
}
func (s *fakePostStore) CreateComment(_ context.Context, actor, postID, text string) (Comment, error) {
	comment := Comment{ID: "comment-1", ActorID: actor, PostID: postID, Text: text}
	s.comment = append(s.comment, comment)
	return comment, nil
}
func (s *fakePostStore) Comments(context.Context, string) ([]Comment, error) {
	return s.comment, nil
}

type postVerifier struct{}

func (postVerifier) Verify(context.Context, string, string) (string, error) { return "", nil }

func postRequest(t *testing.T, role accounts.Role, handler http.Handler, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	store := sessions.New(time.Now)
	auth, err := authhttp.New(postVerifier{}, store, "https://example.test", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	token, err := store.IssueActor(sessions.Actor{ID: "actor-1", Role: string(role)}, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	protected := handler
	req := httptest.NewRequest(method, "https://example.test"+path, strings.NewReader(body))
	req.Header.Set("Origin", "https://example.test")
	if strings.Contains(path, "/posts/") {
		req.SetPathValue("post_id", "post-1")
	}
	req.AddCookie(&http.Cookie{Name: "__Host-session", Value: token})
	rec := httptest.NewRecorder()
	authenticated := auth.Require(protected)
	if role == accounts.RoleAdmin {
		authenticated = auth.RequireRole(accounts.RoleAdmin)(http.HandlerFunc(handler.ServeHTTP))
	}
	if role == accounts.RoleBusiness {
		authenticated = auth.RequireRole(accounts.RoleBusiness)(http.HandlerFunc(handler.ServeHTTP))
	}
	authenticated.ServeHTTP(rec, req)
	return rec
}

func TestBusinessPromotionNeedsAdminApproval(t *testing.T) {
	store := &fakePostStore{}
	h := NewHandler(store)
	created := postRequest(t, accounts.RoleBusiness, http.HandlerFunc(h.Create), http.MethodPost, "/v1/posts", `{"kind":"promotion","text":"Offer"}`)
	if created.Code != http.StatusCreated {
		t.Fatalf("create status = %d: %s", created.Code, created.Body.String())
	}
	feed := postRequest(t, accounts.RoleMember, http.HandlerFunc(h.Feed), http.MethodGet, "/v1/feed", "")
	if strings.Contains(feed.Body.String(), "Offer") {
		t.Fatal("unapproved promotion appeared in feed")
	}
	pending := postRequest(t, accounts.RoleAdmin, http.HandlerFunc(h.Pending), http.MethodGet, "/v1/admin/posts/pending", "")
	if pending.Code != http.StatusOK || !strings.Contains(pending.Body.String(), "Offer") {
		t.Fatalf("pending response = %d: %s", pending.Code, pending.Body.String())
	}
}

func TestAdminCanApprovePromotion(t *testing.T) {
	store := &fakePostStore{posts: []Post{{ID: "post-1", Kind: KindPromotion, Status: StatusPending, Text: "Offer"}}}
	h := NewHandler(store)
	rec := postRequest(t, accounts.RoleAdmin, http.HandlerFunc(h.Approve), http.MethodPost, "/v1/admin/posts/post-1/approve", "")
	if rec.Code != http.StatusNoContent {
		t.Fatalf("approve status = %d: %s", rec.Code, rec.Body.String())
	}
	if store.posts[0].Status != StatusApproved {
		t.Fatal("promotion was not approved")
	}
}

func TestMemberCanLikePostAndToggleLike(t *testing.T) {
	store := &fakePostStore{posts: []Post{{ID: "post-1", Kind: KindMoment, Status: StatusApproved, Text: "Moment"}}}
	h := NewHandler(store)
	liked := postRequest(t, accounts.RoleMember, http.HandlerFunc(h.Like), http.MethodPost, "/v1/posts/post-1/like", "")
	if liked.Code != http.StatusNoContent {
		t.Fatalf("like status = %d: %s", liked.Code, liked.Body.String())
	}
	if store.likes != 1 {
		t.Fatalf("likes = %d, want 1", store.likes)
	}
	unliked := postRequest(t, accounts.RoleMember, http.HandlerFunc(h.Like), http.MethodPost, "/v1/posts/post-1/like", "")
	if unliked.Code != http.StatusNoContent {
		t.Fatalf("unlike status = %d: %s", unliked.Code, unliked.Body.String())
	}
	if store.likes != 0 {
		t.Fatalf("likes = %d, want 0 after toggle", store.likes)
	}
}

func TestMemberCanCreateAndListComment(t *testing.T) {
	store := &fakePostStore{posts: []Post{{ID: "post-1", Kind: KindMoment, Status: StatusApproved, Text: "Moment"}}}
	h := NewHandler(store)
	created := postRequest(t, accounts.RoleMember, http.HandlerFunc(h.Comment), http.MethodPost, "/v1/posts/post-1/comments", `{"text":"Nice trip"}`)
	if created.Code != http.StatusCreated {
		t.Fatalf("comment status = %d: %s", created.Code, created.Body.String())
	}
	listed := postRequest(t, accounts.RoleMember, http.HandlerFunc(h.Comments), http.MethodGet, "/v1/posts/post-1/comments", "")
	if listed.Code != http.StatusOK || !strings.Contains(listed.Body.String(), "Nice trip") {
		t.Fatalf("comments response = %d: %s", listed.Code, listed.Body.String())
	}
}

func TestLikeUnknownPostReturnsNotFound(t *testing.T) {
	h := NewHandler(&fakePostStore{})
	rec := postRequest(t, accounts.RoleMember, http.HandlerFunc(h.Like), http.MethodPost, "/v1/posts/missing/like", "")
	if rec.Code != http.StatusNotFound {
		t.Fatalf("like status = %d: %s", rec.Code, rec.Body.String())
	}
}
