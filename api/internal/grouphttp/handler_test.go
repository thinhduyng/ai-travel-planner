package grouphttp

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

type verifier struct{}

func (verifier) Verify(_ context.Context, id, _ string) (string, error) { return id, nil }
func setup(t *testing.T) (*http.ServeMux, *http.Cookie) {
	t.Helper()
	auth, err := authhttp.New(verifier{}, sessions.New(time.Now), "https://example.com", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	New(nil).Register(mux, auth)
	r := httptest.NewRequest("POST", "https://example.com/v1/sessions", strings.NewReader(`{"id":"alice","password":"test"}`))
	r.Header.Set("Origin", "https://example.com")
	w := httptest.NewRecorder()
	auth.Login(w, r)
	return mux, w.Result().Cookies()[0]
}
func TestBoundaryValidation(t *testing.T) {
	mux, cookie := setup(t)
	for _, tc := range []struct {
		method, path, body string
		cookie             bool
		origin             string
		status             int
	}{
		{"POST", "/v1/groups", `{"total_cap_vnd":10}`, false, "https://example.com", 401},
		{"POST", "/v1/groups", `{"total_cap_vnd":10}`, true, "https://evil.example", 403},
		{"GET", "/v1/groups", "", false, "", 401},
		{"GET", "/v1/groups/g", "", false, "", 401},
		{"POST", "/v1/groups", `{}`, true, "https://example.com", 400},
		{"POST", "/v1/groups", `{"total_cap_vnd":null}`, true, "https://example.com", 400},
		{"POST", "/v1/groups", `{"total_cap_vnd":-1}`, true, "https://example.com", 400},
		{"POST", "/v1/groups", `{"total_cap_vnd":1,"actor":"bob"}`, true, "https://example.com", 400},
		{"POST", "/v1/groups", `{"total_cap_vnd":1} {}`, true, "https://example.com", 400},
		{"PUT", "/v1/groups/g/cap", `{}`, true, "https://example.com", 400},
		{"PUT", "/v1/groups/g/members/bob/cap", `{"cap_vnd":1}`, true, "https://example.com", 403},
		{"POST", "/v1/groups/g/invites", `{"expires_at":"2099-01-01T00:00:00Z"}`, true, "https://example.com", 400},
		{"POST", "/v1/group-invites/bad/join", `{"actor":"bob"}`, true, "https://example.com", 400},
	} {
		t.Run(tc.method+tc.path+tc.body, func(t *testing.T) {
			r := httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body))
			if tc.origin != "" {
				r.Header.Set("Origin", tc.origin)
			}
			if tc.cookie {
				r.AddCookie(cookie)
			}
			w := httptest.NewRecorder()
			mux.ServeHTTP(w, r)
			if w.Code != tc.status {
				t.Fatalf("got %d want %d: %s", w.Code, tc.status, w.Body.String())
			}
			if !strings.Contains(w.Body.String(), `"details":[]`) {
				t.Fatal("missing error array")
			}
		})
	}
}
