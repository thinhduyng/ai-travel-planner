package profilehttp

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/profiles"
	"github.com/thinhduyng/ai-travel-planner/api/internal/sessions"
)

type profileStoreFake struct {
	readID       string
	updatedID    string
	updatedItems []string
}

func (s *profileStoreFake) Get(_ context.Context, id string) (profiles.Profile, error) {
	s.readID = id
	return profiles.Profile{ID: id, Interests: []string{"museums"}}, nil
}

func (s *profileStoreFake) ReplaceInterests(_ context.Context, id string, interests []string) (profiles.Profile, error) {
	normalized, err := profiles.NormalizeInterests(interests)
	if err != nil {
		return profiles.Profile{}, err
	}
	s.updatedID = id
	s.updatedItems = normalized
	return profiles.Profile{ID: id, Interests: normalized}, nil
}

type profileVerifier struct{}

func (profileVerifier) Verify(context.Context, string, string) (string, error) {
	return "", nil
}

func serveAuthenticated(t *testing.T, handler http.Handler, method, path, body string, authenticated bool) *httptest.ResponseRecorder {
	t.Helper()
	sessionStore := sessions.New(time.Now)
	auth, err := authhttp.New(profileVerifier{}, sessionStore, "https://example.test", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(method, "https://example.test"+path, strings.NewReader(body))
	if method != http.MethodGet {
		request.Header.Set("Origin", "https://example.test")
	}
	if authenticated {
		value, err := sessionStore.Issue("trusted-account", time.Hour)
		if err != nil {
			t.Fatal(err)
		}
		request.AddCookie(&http.Cookie{Name: "__Host-session", Value: value})
	}
	recorder := httptest.NewRecorder()
	auth.Require(handler).ServeHTTP(recorder, request)
	return recorder
}

func TestMeReadsProfileForAuthenticatedActor(t *testing.T) {
	store := &profileStoreFake{}
	handler := New(store)
	response := serveAuthenticated(t, http.HandlerFunc(handler.Me), http.MethodGet, "/v1/me", "", true)
	if response.Code != http.StatusOK {
		t.Fatalf("GET /v1/me status = %d, want 200: %s", response.Code, response.Body.String())
	}
	if response.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("profile response is cacheable")
	}
	if store.readID != "trusted-account" {
		t.Fatalf("profile read actor = %q, want trusted-account", store.readID)
	}
	var got meResponse
	if err := json.Unmarshal(response.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.ID != "trusted-account" || got.Role != "member" || len(got.Interests) != 1 || got.Interests[0] != "museums" {
		t.Fatalf("profile response = %#v", got)
	}
}

func TestMeReturnsSessionRole(t *testing.T) {
	store := &profileStoreFake{}
	handler := New(store)
	sessionStore := sessions.New(time.Now)
	auth, err := authhttp.New(profileVerifier{}, sessionStore, "https://example.test", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	token, err := sessionStore.IssueActor(sessions.Actor{ID: "admin-1", Role: "admin"}, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodGet, "https://example.test/v1/me", nil)
	req.AddCookie(&http.Cookie{Name: "__Host-session", Value: token})
	rec := httptest.NewRecorder()
	auth.Require(http.HandlerFunc(handler.Me)).ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /v1/me status = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	var got meResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.ID != "admin-1" || got.Role != "admin" {
		t.Fatalf("got = %#v, want id=admin-1 role=admin", got)
	}
}

func TestUpdateProfileUsesAuthenticatedActor(t *testing.T) {
	store := &profileStoreFake{}
	handler := New(store)
	response := serveAuthenticated(t, http.HandlerFunc(handler.UpdateProfile), http.MethodPut, "/v1/me/profile", `{"interests":[" food ","museums"]}`, true)
	if response.Code != http.StatusOK {
		t.Fatalf("PUT /v1/me/profile status = %d, want 200: %s", response.Code, response.Body.String())
	}
	if response.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("profile update response is cacheable")
	}
	if store.updatedID != "trusted-account" {
		t.Fatalf("profile update actor = %q, want trusted-account", store.updatedID)
	}
	if strings.Join(store.updatedItems, ",") != "food,museums" {
		t.Fatalf("stored interests = %#v", store.updatedItems)
	}
}

func TestUpdateProfileRejectsClientSuppliedIdentity(t *testing.T) {
	store := &profileStoreFake{}
	handler := New(store)
	response := serveAuthenticated(t, http.HandlerFunc(handler.UpdateProfile), http.MethodPut, "/v1/me/profile", `{"id":"attacker","interests":[]}`, true)
	if response.Code != http.StatusBadRequest {
		t.Fatalf("PUT /v1/me/profile status = %d, want 400", response.Code)
	}
	if store.updatedID != "" {
		t.Fatalf("profile store called for actor %q", store.updatedID)
	}
}

func TestUpdateProfileRequiresInterestsArray(t *testing.T) {
	for _, body := range []string{`{}`, `{"interests":null}`} {
		store := &profileStoreFake{}
		handler := New(store)
		response := serveAuthenticated(t, http.HandlerFunc(handler.UpdateProfile), http.MethodPut, "/v1/me/profile", body, true)
		if response.Code != http.StatusBadRequest {
			t.Errorf("PUT with %s status = %d, want 400", body, response.Code)
		}
		if store.updatedID != "" {
			t.Errorf("profile store called for actor %q with body %s", store.updatedID, body)
		}
	}
}

func TestMeRequiresSession(t *testing.T) {
	handler := New(&profileStoreFake{})
	response := serveAuthenticated(t, http.HandlerFunc(handler.Me), http.MethodGet, "/v1/me", "", false)
	if response.Code != http.StatusUnauthorized {
		t.Fatalf("GET /v1/me status = %d, want 401", response.Code)
	}
}
