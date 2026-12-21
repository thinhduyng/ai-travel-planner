package drafts

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/sessions"
)

func TestSerializationFailureIsVersionConflict(t *testing.T) {
	w := httptest.NewRecorder()
	handleError(w, httptest.NewRequest("PUT", "/", nil), &pgconn.PgError{Code: "40001"}, nil)
	if w.Code != http.StatusConflict {
		t.Fatalf("concurrent edit status = %d, want 409", w.Code)
	}
}

type testVerifier struct{}

func (testVerifier) Verify(context.Context, string, string) (string, error) { return "alice", nil }

func TestMalformedBodiesRejected(t *testing.T) {
	sessionsStore := sessions.New(time.Now)
	auth, err := authhttp.New(testVerifier{}, sessionsStore, "https://example.com", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	login := httptest.NewRequest("POST", "https://example.com/login", strings.NewReader(`{"id":"alice","password":"x"}`))
	login.Header.Set("Origin", "https://example.com")
	loginResponse := httptest.NewRecorder()
	auth.Login(loginResponse, login)
	cookie := loginResponse.Result().Cookies()[0]
	mux := http.NewServeMux()
	NewHandler(nil).Register(mux, auth)
	for _, body := range []string{`{"version":0}`, `{"version":1,"unexpected":true}`, `{"version":1} {}`, strings.Repeat(" ", 256<<10) + `{"version":1}`} {
		r := httptest.NewRequest("POST", "https://example.com/v1/drafts/d/save", strings.NewReader(body))
		r.Header.Set("Origin", "https://example.com")
		r.AddCookie(cookie)
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != 400 {
			t.Errorf("body rejected: got %d", w.Code)
		}
	}
}

func TestRoutesRequireAuthentication(t *testing.T) {
	auth, err := authhttp.New(testVerifier{}, sessions.New(time.Now), "https://example.com", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	NewHandler(nil).Register(mux, auth)
	for _, tc := range []struct{ method, path string }{
		{"POST", "/v1/groups/g/drafts"}, {"GET", "/v1/groups/g/drafts"}, {"GET", "/v1/drafts/d"},
		{"POST", "/v1/drafts/d/candidates/confirm"}, {"PUT", "/v1/drafts/d/schedule"},
		{"POST", "/v1/drafts/d/save"}, {"GET", "/v1/groups/g/plans"}, {"GET", "/v1/groups/g/plans/p"},
		{"PUT", "/v1/groups/g/plans/p"},
	} {
		t.Run(tc.method+tc.path, func(t *testing.T) {
			r := httptest.NewRequest(tc.method, "https://example.com"+tc.path, nil)
			r.Header.Set("Origin", "https://example.com")
			w := httptest.NewRecorder()
			mux.ServeHTTP(w, r)
			if w.Code != http.StatusUnauthorized {
				t.Fatalf("got %d, want 401: %s", w.Code, w.Body.String())
			}
		})
	}
}
