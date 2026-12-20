package telemetry

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestPlanningSessionHandlerEmitsStructuredTimingLog(t *testing.T) {
	var buf bytes.Buffer
	handler := PlanningSessionHandler{Logger: slog.New(slog.NewJSONHandler(&buf, nil))}

	req := httptest.NewRequest(http.MethodPost, "/v1/telemetry/planning-session", strings.NewReader(
		`{"event":"plan_saved","session_id":"sess-0123456789ab","run_id":"0123456789abcdef0123456789abcdef","mode":"agent","request_id":"req-01","duration_ms":14250,"edits_before_save":2,"violations_blocked":1}`,
	))
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want 204: %s", rec.Code, rec.Body.String())
	}
	var got map[string]any
	if err := json.Unmarshal(buf.Bytes(), &got); err != nil {
		t.Fatalf("log is not valid JSON: %v", err)
	}
	if got["event"] != "planning_plan_saved" || got["mode"] != "agent" || got["request_id"] != "req-01" {
		t.Fatalf("unexpected log payload: %#v", got)
	}
	if got["edits_before_save"] != float64(2) || got["violations_blocked"] != float64(1) {
		t.Fatalf("unexpected counters: %#v", got)
	}
}

func TestPlanningSessionHandlerRejectsInvalidPayload(t *testing.T) {
	handler := PlanningSessionHandler{}
	for _, body := range []string{
		`{"event":"bad","session_id":"sess-12345678","mode":"manual"}`,
		`{"event":"request_opened","session_id":"sess-12345678","mode":"other"}`,
		`{"event":"request_opened","session_id":"bad","mode":"manual"}`,
		`{"event":"request_opened","session_id":"sess-12345678","mode":"manual","email":"leak@example.com"}`,
	} {
		req := httptest.NewRequest(http.MethodPost, "/v1/telemetry/planning-session", strings.NewReader(body))
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusBadRequest {
			t.Errorf("body %s: status = %d, want 400", body, rec.Code)
		}
	}
}
