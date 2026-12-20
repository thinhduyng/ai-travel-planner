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
	optedIn bool
	list    []Candidate
	blocked []string
	reports []Report
}

func (s *fakeStore) GetOptIn(context.Context, string) (bool, error) { return s.optedIn, nil }
func (s *fakeStore) SetOptIn(_ context.Context, _ string, v bool) error {
	s.optedIn = v
	return nil
}
func (s *fakeStore) List(context.Context, string) ([]Candidate, error) { return s.list, nil }
func (s *fakeStore) Block(_ context.Context, _, alias string) error {
	if alias == "missing" {
		return ErrNotFound
	}
	s.blocked = append(s.blocked, alias)
	return nil
}
func (s *fakeStore) Report(_ context.Context, _, alias, reason string) (Report, error) {
	if alias == "missing" {
		return Report{}, ErrNotFound
	}
	rep := Report{ID: "rep-1", TargetAlias: alias, Reason: reason}
	s.reports = append(s.reports, rep)
	return rep, nil
}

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
	store := &fakeStore{list: []Candidate{{Alias: "companion-1", SharedInterests: 2, MatchScore: 70, MatchReason: "2 shared interest(s)"}}}
	h := NewHandler(store)
	req := httptest.NewRequest(http.MethodPost, "https://example.test/v1/me/companion-opt-in", strings.NewReader(`{"opt_in":true}`))
	req.Header.Set("Origin", "https://example.test")
	rec := httptest.NewRecorder()
	companionAuth(t, http.HandlerFunc(h.OptIn)).ServeHTTP(rec, req)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("opt-in status = %d: %s", rec.Code, rec.Body.String())
	}

	req = httptest.NewRequest(http.MethodGet, "https://example.test/v1/me/companion-opt-in", nil)
	rec = httptest.NewRecorder()
	companionAuth(t, http.HandlerFunc(h.GetOptIn)).ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"opted_in":true`) {
		t.Fatalf("get opt-in = %d: %s", rec.Code, rec.Body.String())
	}

	req = httptest.NewRequest(http.MethodGet, "https://example.test/v1/companions", nil)
	req.Header.Set("Origin", "https://example.test")
	rec = httptest.NewRecorder()
	companionAuth(t, http.HandlerFunc(h.List)).ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "companion-1") || !strings.Contains(rec.Body.String(), `"match_score":70`) {
		t.Fatalf("list response = %d: %s", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), "actor-1") {
		t.Fatal("candidate response leaked account ID")
	}
}

func TestBlockAndReportCompanion(t *testing.T) {
	store := &fakeStore{}
	h := NewHandler(store)

	req := httptest.NewRequest(http.MethodPost, "https://example.test/v1/companions/companion-1/block", nil)
	req.Header.Set("Origin", "https://example.test")
	req.SetPathValue("alias", "companion-1")
	rec := httptest.NewRecorder()
	companionAuth(t, http.HandlerFunc(h.Block)).ServeHTTP(rec, req)
	if rec.Code != http.StatusNoContent || len(store.blocked) != 1 || store.blocked[0] != "companion-1" {
		t.Fatalf("block = %d, blocked=%#v", rec.Code, store.blocked)
	}

	req = httptest.NewRequest(http.MethodPost, "https://example.test/v1/companions/companion-1/report", strings.NewReader(`{"reason":"Spam messages"}`))
	req.Header.Set("Origin", "https://example.test")
	req.SetPathValue("alias", "companion-1")
	rec = httptest.NewRecorder()
	companionAuth(t, http.HandlerFunc(h.Report)).ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated || len(store.reports) != 1 || store.reports[0].TargetAlias != "companion-1" {
		t.Fatalf("report = %d, reports=%#v", rec.Code, store.reports)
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

func TestComputeMatchScore(t *testing.T) {
	score, _ := computeMatchScore(3, 3, 3)
	if score < 90 || score > 99 {
		t.Fatalf("identical interests score = %d, want [90,99]", score)
	}
	zero, _ := computeMatchScore(0, 3, 3)
	if zero >= score {
		t.Fatalf("zero overlap score %d should be less than full overlap %d", zero, score)
	}
}
