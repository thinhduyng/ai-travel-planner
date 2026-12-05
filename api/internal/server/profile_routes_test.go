package server

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/profilehttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/profiles"
	"github.com/thinhduyng/ai-travel-planner/api/internal/sessions"
)

type profileRouteStore struct{}

func (profileRouteStore) Get(_ context.Context, id string) (profiles.Profile, error) {
	return profiles.Profile{ID: id, Interests: []string{}}, nil
}

func (profileRouteStore) ReplaceInterests(_ context.Context, id string, interests []string) (profiles.Profile, error) {
	return profiles.Profile{ID: id, Interests: interests}, nil
}

type profileRouteVerifier struct{}

func (profileRouteVerifier) Verify(context.Context, string, string) (string, error) {
	return "trusted-account", nil
}

func TestProfileRoutesRequireAuthentication(t *testing.T) {
	sessionStore := sessions.New(time.Now)
	auth, err := authhttp.New(profileRouteVerifier{}, sessionStore, "https://example.test", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	handler := New(Options{Auth: auth, Profile: profilehttp.New(profileRouteStore{})})
	for _, tc := range []struct {
		method, path, body string
	}{
		{http.MethodGet, "/v1/me", ""},
		{http.MethodPut, "/v1/me/profile", `{"interests":["food"]}`},
	} {
		request := httptest.NewRequest(tc.method, "https://example.test"+tc.path, strings.NewReader(tc.body))
		request.Header.Set("Origin", "https://example.test")
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, request)
		if recorder.Code != http.StatusUnauthorized {
			t.Errorf("%s %s without session status = %d, want 401", tc.method, tc.path, recorder.Code)
		}
	}
	value, err := sessionStore.Issue("trusted-account", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodGet, "https://example.test/v1/me", nil)
	request.AddCookie(&http.Cookie{Name: "__Host-session", Value: value})
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusOK {
		t.Fatalf("GET /v1/me with session status = %d: %s", recorder.Code, recorder.Body.String())
	}
}
