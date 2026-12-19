package server

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/agenthttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/groups"
	"github.com/thinhduyng/ai-travel-planner/api/internal/placeactivity"
	"github.com/thinhduyng/ai-travel-planner/api/internal/sessions"
)

type agentRouteVerifier struct{}

func (agentRouteVerifier) Verify(context.Context, string, string) (string, error) {
	return "", nil
}

type agentRouteGroups struct{}

func (agentRouteGroups) Get(context.Context, string, string) (groups.Group, error) {
	return groups.Group{Members: map[string]*int64{"account-1": nil}}, nil
}

func TestPlaceActivityRoutesAreAuthenticatedAndRegistered(t *testing.T) {
	store := sessions.New(time.Now)
	auth, err := authhttp.New(agentRouteVerifier{}, store, "https://example.test", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	handler := New(Options{Auth: auth, PlaceActivity: placeactivity.NewHandler(nil)})
	request := httptest.NewRequest(http.MethodGet, "https://example.test/v1/me/want-to-go", nil)
	request.Header.Set("Origin", "https://example.test")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusUnauthorized {
		t.Fatalf("unauthenticated status = %d, want 401", response.Code)
	}
}

func TestAgentRoutesAreAuthenticatedAndRegistered(t *testing.T) {
	store := sessions.New(time.Now)
	auth, err := authhttp.New(agentRouteVerifier{}, store, "https://example.test", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	handler := New(Options{Auth: auth, Agent: agenthttp.NewHandler(agentRouteGroups{}, nil, nil, nil, nil, nil, nil, nil, nil)})
	unauthenticated := httptest.NewRequest(http.MethodPost, "https://example.test/v1/groups/g/agent/candidates", strings.NewReader(`{}`))
	unauthenticated.Header.Set("Origin", "https://example.test")
	unauthenticatedResponse := httptest.NewRecorder()
	handler.ServeHTTP(unauthenticatedResponse, unauthenticated)
	if unauthenticatedResponse.Code != http.StatusUnauthorized {
		t.Fatalf("unauthenticated status = %d, want 401", unauthenticatedResponse.Code)
	}
	value, err := store.Issue("account-1", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodPost, "https://example.test/v1/groups/g/agent/candidates", strings.NewReader(`{}`))
	request.Header.Set("Origin", "https://example.test")
	request.AddCookie(&http.Cookie{Name: "__Host-session", Value: value})
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusServiceUnavailable {
		t.Fatalf("authenticated route status = %d, want 503 while runner is absent: %s", response.Code, response.Body.String())
	}
}
