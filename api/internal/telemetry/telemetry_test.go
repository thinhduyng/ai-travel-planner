package telemetry

import (
	"context"
	"encoding/json"
	"testing"
)

func TestEventJSONContainsOnlyOperationalFields(t *testing.T) {
	payload, err := json.Marshal(Event{
		Event:        "draft_validation",
		RunID:        "0123456789abcdef0123456789abcdef",
		Operation:    "save",
		Status:       "blocked",
		DurationMS:   12,
		Violations:   2,
		ErrorClass:   "validation",
		PromptTokens: 10,
	})
	if err != nil {
		t.Fatal(err)
	}
	var got map[string]any
	if err := json.Unmarshal(payload, &got); err != nil {
		t.Fatal(err)
	}
	for _, forbidden := range []string{"prompt", "model_output", "account_id", "tool_args", "secret"} {
		if _, ok := got[forbidden]; ok {
			t.Fatalf("event contains forbidden field %q: %s", forbidden, payload)
		}
	}
	if got["event"] != "draft_validation" || got["run_id"] != "0123456789abcdef0123456789abcdef" {
		t.Fatalf("unexpected event: %s", payload)
	}
}

func TestRunIDFromContextAndHeader(t *testing.T) {
	ctx := WithRunID(context.Background(), "run-from-context")
	if got := RunID(ctx, "run-from-header"); got != "run-from-context" {
		t.Fatalf("context run ID = %q", got)
	}
	if got := RunID(context.Background(), "run-from-header"); got != "run-from-header" {
		t.Fatalf("header run ID = %q", got)
	}
}
