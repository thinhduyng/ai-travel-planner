package server

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestHealth(t *testing.T) {
	rec := httptest.NewRecorder()
	New(Options{}).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/health", nil))

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if got := strings.TrimSpace(rec.Body.String()); got != `{"status":"ok"}` {
		t.Fatalf("body = %s", got)
	}
}

func TestVersionUsesConfiguredBuildCommit(t *testing.T) {
	rec := httptest.NewRecorder()
	New(Options{BuildCommit: "abc123"}).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/version", nil))

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if got := strings.TrimSpace(rec.Body.String()); got != `{"commit":"abc123","service":"ai-travel-planner"}` {
		t.Fatalf("body = %s", got)
	}
}

func TestVersionUsesSafeDefaultBuildCommit(t *testing.T) {
	rec := httptest.NewRecorder()
	New(Options{}).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/version", nil))

	if got := strings.TrimSpace(rec.Body.String()); got != `{"commit":"unknown","service":"ai-travel-planner"}` {
		t.Fatalf("body = %s", got)
	}
}
