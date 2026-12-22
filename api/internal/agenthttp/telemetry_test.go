package agenthttp

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"strings"
	"testing"
)

func TestSlogTelemetrySinkEmitsStructuredEvent(t *testing.T) {
	var output bytes.Buffer
	logger := slog.New(slog.NewJSONHandler(&output, nil)).With("service", "ai-travel-planner")

	SlogTelemetrySink{Logger: logger}.Record(context.Background(), TelemetryEvent{
		RunID:     "run-1",
		Operation: "candidates",
		Status:    "success",
	})

	if count := strings.Count(output.String(), `"service"`); count != 1 {
		t.Fatalf(`"service" key appeared %d times, want 1; event=%s`, count, output.String())
	}
	var event map[string]any
	if err := json.Unmarshal(output.Bytes(), &event); err != nil {
		t.Fatalf("telemetry is not JSON: %v", err)
	}
	for key, want := range map[string]string{
		"service": "ai-travel-planner",
		"event":   "agent_run_finished",
		"run_id":  "run-1",
	} {
		if got := event[key]; got != want {
			t.Fatalf("%s = %#v, want %q; event=%s", key, got, want, output.String())
		}
	}
}

func TestTelemetryFinishEmitsSafeToolAndModelEvents(t *testing.T) {
	sink := &telemetryEvents{}
	run := &telemetryRun{
		sink:  sink,
		event: TelemetryEvent{Event: "agent_run_finished", RunID: "run-1", Operation: "schedule"},
	}
	run.finish(context.Background(), RunMeta{
		ToolNames:    []string{"search_places", "validate_plan"},
		PromptTokens: 10,
		OutputTokens: 5,
		RepairRounds: 1,
	}, nil)
	if len(sink.events) != 5 {
		t.Fatalf("events = %d, want tool, tool, model, repair, finish", len(sink.events))
	}
	for _, event := range sink.events {
		if event.RunID != "run-1" {
			t.Fatalf("event lost run ID: %#v", event)
		}
		if event.Operation == "" {
			t.Fatalf("event missing operation: %#v", event)
		}
	}
	if sink.events[0].Event != "agent_tool_call" || sink.events[1].Event != "agent_tool_call" || sink.events[2].Event != "agent_model_call" || sink.events[3].Event != "agent_repair" || sink.events[4].Event != "agent_run_finished" {
		t.Fatalf("unexpected event sequence: %#v", sink.events)
	}
}

func TestTelemetryRunIDsAreIndependent(t *testing.T) {
	first, err := randomID()
	if err != nil {
		t.Fatal(err)
	}
	second, err := randomID()
	if err != nil {
		t.Fatal(err)
	}
	if first == second {
		t.Fatalf("two runs share run ID %q", first)
	}
}

func TestClassifyAgentErrorUsesBoundedCategories(t *testing.T) {
	tests := []struct {
		name string
		err  error
		want string
	}{
		{name: "timeout", err: context.DeadlineExceeded, want: "timeout"},
		{name: "validation", err: ErrToolUnavailable, want: "validation"},
		{name: "provider", err: errors.New("provider unavailable"), want: "provider_error"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := classifyAgentError(tt.err); got != tt.want {
				t.Fatalf("classifyAgentError(%v) = %q, want %q", tt.err, got, tt.want)
			}
		})
	}
}
