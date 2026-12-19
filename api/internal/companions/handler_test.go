package companions

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/sessions"
)

type fakeStore struct {
	list []Candidate
}

func (s *fakeStore) SetOptIn(context.Context, string, bool) error      { return nil }
func (s *fakeStore) List(context.Context, string) ([]Candidate, error) { return s.list, nil }

type verifier struct{}

func (verifier) Verify(context.Context, string, string) (string, error) { return "", nil }

func companionAuth(t *testing.T, handler http.Handler) http.Handler {
	t.Helper()
	store := sessions.New(time.Now)
	auth, err := authhttp.New(verifier{}, store, "https://example.test", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	token, err := store.Issue("actor-1", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		r.AddCookie(&http.Cookie{Name: "__Host-session", Value: token})
		auth.Require(handler).ServeHTTP(w, r)
	})
}

func TestOptInAndListCandidates(t *testing.T) {
	store := &fakeStore{list: []Candidate{{Alias: "companion-1", SharedInterests: 2}}}
	h := NewHandler(store)
	req := httptest.NewRequest(http.MethodPost, "https://example.test/v1/me/companion-opt-in", strings.NewReader(`{"opt_in":true}`))
	req.Header.Set("Origin", "https://example.test")
	rec := httptest.NewRecorder()
	companionAuth(t, http.HandlerFunc(h.OptIn)).ServeHTTP(rec, req)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("opt-in status = %d: %s", rec.Code, rec.Body.String())
	}

	req = httptest.NewRequest(http.MethodGet, "https://example.test/v1/companions", nil)
	req.Header.Set("Origin", "https://example.test")
	rec = httptest.NewRecorder()
	companionAuth(t, http.HandlerFunc(h.List)).ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "companion-1") {
		t.Fatalf("list response = %d: %s", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), "actor-1") {
		t.Fatal("candidate response leaked account ID")
	}
}

func TestOptInRejectsUnknownFields(t *testing.T) {
	h := NewHandler(&fakeStore{})
	req := httptest.NewRequest(http.MethodPost, "https://example.test/v1/me/companion-opt-in", strings.NewReader(`{"opt_in":true,"email":"secret"}`))
	req.Header.Set("Origin", "https://example.test")
	rec := httptest.NewRecorder()
	companionAuth(t, http.HandlerFunc(h.OptIn)).ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d: %s", rec.Code, rec.Body.String())
	}
}
