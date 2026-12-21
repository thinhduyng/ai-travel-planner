package telemetry

import (
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"regexp"
	"strings"
)

var (
	validSessionID = regexp.MustCompile(`^[a-zA-Z0-9_-]{8,64}$`)
	validRequestID = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,32}$`)
)

// PlanningSessionHandler records privacy-safe timing events for manual and agent planning runs.
type PlanningSessionHandler struct {
	Logger *slog.Logger
}

// ServeHTTP handles POST /v1/telemetry/planning-session.
func (h PlanningSessionHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "method_not_allowed", "Method not allowed")
		return
	}
	var input struct {
		Event             string `json:"event"`
		SessionID         string `json:"session_id"`
		RunID             string `json:"run_id"`
		Mode              string `json:"mode"`
		RequestID         string `json:"request_id"`
		DurationMS        int64  `json:"duration_ms"`
		EditsBeforeSave   int    `json:"edits_before_save"`
		ViolationsBlocked int    `json:"violations_blocked"`
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048))
	dec.DisallowUnknownFields()
	if dec.Decode(&input) != nil || dec.Decode(new(any)) != io.EOF {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid telemetry event")
		return
	}
	eventName := ""
	switch input.Event {
	case "request_opened":
		eventName = "planning_request_opened"
	case "plan_saved":
		eventName = "planning_plan_saved"
	default:
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid event type")
		return
	}
	if input.Mode != "agent" && input.Mode != "manual" {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid planning mode")
		return
	}
	sessionID := strings.TrimSpace(input.SessionID)
	runID := strings.TrimSpace(input.RunID)
	requestID := strings.TrimSpace(input.RequestID)
	if !validSessionID.MatchString(sessionID) {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid session_id")
		return
	}
	if runID != "" && !validSessionID.MatchString(runID) {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid run_id")
		return
	}
	if requestID != "" && !validRequestID.MatchString(requestID) {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid request_id")
		return
	}
	if input.DurationMS < 0 || input.DurationMS > 86_400_000 ||
		input.EditsBeforeSave < 0 || input.EditsBeforeSave > 1000 ||
		input.ViolationsBlocked < 0 || input.ViolationsBlocked > 1000 {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid numeric counters")
		return
	}
	if runID == "" {
		runID = sessionID
	}
	logger := h.Logger
	if logger == nil {
		logger = slog.Default()
	}
	logger.InfoContext(r.Context(), eventName,
		"service", "ai-travel-planner",
		"event", eventName,
		"session_id", sessionID,
		"run_id", runID,
		"mode", input.Mode,
		"request_id", requestID,
		"duration_ms", input.DurationMS,
		"edits_before_save", input.EditsBeforeSave,
		"violations_blocked", input.ViolationsBlocked,
	)
	w.WriteHeader(http.StatusNoContent)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"error": map[string]any{"code": code, "message": message, "details": []any{}},
	})
}
