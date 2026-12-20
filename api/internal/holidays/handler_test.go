package holidays

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestListReturnsVietnamHolidaysForRequestedYear(t *testing.T) {
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/v1/holidays?year=2026", nil)
	NewHandler().ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	body := rec.Body.String()
	if !strings.Contains(body, `"date":"2026-01-01"`) || !strings.Contains(body, `"name":"New Year's Day"`) {
		t.Fatalf("missing deterministic holiday: %s", body)
	}
}

func TestListRejectsInvalidYear(t *testing.T) {
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/v1/holidays?year=20x6", nil)
	NewHandler().ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400: %s", rec.Code, rec.Body.String())
	}
}
