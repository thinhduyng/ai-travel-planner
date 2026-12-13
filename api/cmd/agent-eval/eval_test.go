package main

import (
	"bufio"
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

func TestRunEvalOfflineOnDevSet(t *testing.T) {
	outDir := t.TempDir()
	plansPath := filepath.Join(outDir, "plans.jsonl")
	toolsPath := filepath.Join(outDir, "tool-log.jsonl")

	summary, err := runEval(context.Background(), runConfig{
		dataDir:      filepath.Join("..", "..", "..", "data", "atp-data-export"),
		requestsPath: filepath.Join("..", "..", "..", "data", "travel-eval", "dev-set", "requests.jsonl"),
		plansPath:    plansPath,
		toolsPath:    toolsPath,
		model:        offlineFakeModel{},
		modelName:    "offline-fake",
	})
	if err != nil {
		t.Fatalf("runEval failed: %v", err)
	}
	if summary.Requests != 12 {
		t.Fatalf("requests = %d, want 12", summary.Requests)
	}

	toolCounts := make(map[string]int)
	tf, err := os.Open(toolsPath)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tf.Close() }()
	scanner := bufio.NewScanner(tf)
	for scanner.Scan() {
		var entry toolLogLine
		if err := json.Unmarshal(scanner.Bytes(), &entry); err != nil {
			t.Fatalf("invalid tool-log JSON: %v", err)
		}
		if entry.RequestID == "" || entry.Seq < 1 || entry.Tool == "" {
			t.Fatalf("malformed tool-log entry: %+v", entry)
		}
		toolCounts[entry.RequestID]++
	}
	if err := scanner.Err(); err != nil {
		t.Fatal(err)
	}

	pf, err := os.Open(plansPath)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = pf.Close() }()
	scanner = bufio.NewScanner(pf)
	planCount := 0
	for scanner.Scan() {
		var plan planLine
		if err := json.Unmarshal(scanner.Bytes(), &plan); err != nil {
			t.Fatalf("invalid plans JSON: %v", err)
		}
		planCount++
		if len(plan.Stops) == 0 {
			t.Errorf("plan %s has no stops", plan.RequestID)
		}
		if plan.ToolCalls > 12 {
			t.Errorf("plan %s toolCalls = %d, exceeds 12", plan.RequestID, plan.ToolCalls)
		}
		if plan.ToolCalls != toolCounts[plan.RequestID] {
			t.Errorf("plan %s toolCalls = %d != logged %d", plan.RequestID, plan.ToolCalls, toolCounts[plan.RequestID])
		}
		if plan.Seconds > 90 {
			t.Errorf("plan %s seconds = %.2f, exceeds 90", plan.RequestID, plan.Seconds)
		}
		if len(plan.PerPersonCost) == 0 {
			t.Errorf("plan %s missing perPersonCost", plan.RequestID)
		}
	}
	if err := scanner.Err(); err != nil {
		t.Fatal(err)
	}
	if planCount != 12 {
		t.Fatalf("plans written = %d, want 12", planCount)
	}
}
