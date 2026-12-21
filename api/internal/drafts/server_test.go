package drafts_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/drafts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/server"
	"github.com/thinhduyng/ai-travel-planner/api/internal/sessions"
)

type verifier struct{}

func (verifier) Verify(context.Context, string, string) (string, error) { return "alice", nil }

func TestServerSessionAndDraftWiring(t *testing.T) {
	auth, err := authhttp.New(verifier{}, sessions.New(time.Now), "https://example.com", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	h := server.New(server.Options{Auth: auth, Drafts: drafts.NewHandler(nil)})
	r := httptest.NewRequest("POST", "https://example.com/v1/sessions", strings.NewReader(`{"id":"alice","password":"x"}`))
	r.Header.Set("Origin", "https://example.com")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != http.StatusNoContent {
		t.Fatalf("login: %d", w.Code)
	}
	cookies := w.Result().Cookies()
	if len(cookies) != 1 {
		t.Fatal("missing session cookie")
	}
	r = httptest.NewRequest("GET", "https://example.com/v1/drafts/d", nil)
	w = httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("unprotected draft: %d", w.Code)
	}
	r = httptest.NewRequest("POST", "https://example.com/v1/sessions/logout", nil)
	r.Header.Set("Origin", "https://example.com")
	r.AddCookie(cookies[0])
	w = httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != http.StatusNoContent {
		t.Fatalf("logout: %d", w.Code)
	}
}
