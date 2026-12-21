package problemreports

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

type fakeReportStore struct {
	reports []Report
}

func (s *fakeReportStore) Create(_ context.Context, actor, runID, placeID, category, details string) (Report, error) {
	r := Report{ID: "report-1", ActorID: actor, RunID: runID, PlaceID: placeID, Category: category, Details: details}
	s.reports = append(s.reports, r)
	return r, nil
}
func (s *fakeReportStore) List(context.Context, string) ([]Report, error) { return s.reports, nil }
func (s *fakeReportStore) ListAll(context.Context) ([]Report, error)      { return s.reports, nil }

type reportVerifier struct{}

func (reportVerifier) Verify(context.Context, string, string) (string, error) { return "", nil }

func reportAuth(t *testing.T, handler http.Handler) http.Handler {
	return reportAuthRole(t, handler, "member")
}

func reportAuthRole(t *testing.T, handler http.Handler, role string) http.Handler {
	return reportAuthWithGuard(t, handler, role, false)
}

func reportAdminAuth(t *testing.T, handler http.Handler, role string) http.Handler {
	return reportAuthWithGuard(t, handler, role, true)
}

func reportAuthWithGuard(t *testing.T, handler http.Handler, role string, adminRoute bool) http.Handler {
	t.Helper()
	store := sessions.New(time.Now)
	auth, err := authhttp.New(reportVerifier{}, store, "https://example.test", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	token, err := store.IssueActor(sessions.Actor{ID: "member-1", Role: role}, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	protected := auth.Require(handler)
	if adminRoute {
		protected = auth.RequireRole(accounts.RoleAdmin)(handler)
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		r.AddCookie(&http.Cookie{Name: "__Host-session", Value: token})
		protected.ServeHTTP(w, r)
	})
}

func TestCreateReportLinksOpaqueRunID(t *testing.T) {
	store := &fakeReportStore{}
	handler := NewHandler(store)
	req := httptest.NewRequest(http.MethodPost, "https://example.test/v1/me/problem-reports", strings.NewReader(`{"run_id":"0123456789abcdef0123456789abcdef","place_id":"p001","category":"closed","details":"Place was closed"}`))
	req.Header.Set("Origin", "https://example.test")
	rec := httptest.NewRecorder()
	reportAuth(t, http.HandlerFunc(handler.Create)).ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201: %s", rec.Code, rec.Body.String())
	}
	if len(store.reports) != 1 || store.reports[0].RunID == "" || store.reports[0].PlaceID != "p001" || store.reports[0].Category != "closed" {
		t.Fatalf("reports = %#v", store.reports)
	}
	if strings.Contains(rec.Body.String(), "member-1") {
		t.Fatal("response leaked actor ID")
	}
}

func TestCreateReportRejectsInvalidCategory(t *testing.T) {
	handler := NewHandler(&fakeReportStore{})
	req := httptest.NewRequest(http.MethodPost, "https://example.test/v1/me/problem-reports", strings.NewReader(`{"run_id":"0123456789abcdef0123456789abcdef","category":"secret","details":"bad"}`))
	req.Header.Set("Origin", "https://example.test")
	rec := httptest.NewRecorder()
	reportAuth(t, http.HandlerFunc(handler.Create)).ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400: %s", rec.Code, rec.Body.String())
	}
}

func TestAdminCanListAllReports(t *testing.T) {
	handler := NewHandler(&fakeReportStore{reports: []Report{{ID: "report-1", RunID: "0123456789abcdef0123456789abcdef", Category: "agent_error"}}})
	req := httptest.NewRequest(http.MethodGet, "https://example.test/v1/admin/problem-reports", nil)
	req.Header.Set("Origin", "https://example.test")
	rec := httptest.NewRecorder()
	reportAdminAuth(t, http.HandlerFunc(handler.AdminList), "admin").ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "report-1") {
		t.Fatalf("status = %d: %s", rec.Code, rec.Body.String())
	}
}

func TestMemberCannotListAllReports(t *testing.T) {
	handler := NewHandler(&fakeReportStore{})
	req := httptest.NewRequest(http.MethodGet, "https://example.test/v1/admin/problem-reports", nil)
	req.Header.Set("Origin", "https://example.test")
	rec := httptest.NewRecorder()
	reportAdminAuth(t, http.HandlerFunc(handler.AdminList), "member").ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d: %s", rec.Code, rec.Body.String())
	}
}
