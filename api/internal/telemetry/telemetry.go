// Package telemetry contains privacy-safe operational events shared by backend domains.
package telemetry

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"log/slog"
)

type contextKey struct{}

// Event contains only aggregate operational metadata. Never add request payloads,
// identities, credentials, prompts, model output, or raw tool arguments here.
type Event struct {
	Event        string `json:"event"`
	RunID        string `json:"run_id"`
	Operation    string `json:"operation"`
	Status       string `json:"status"`
	DurationMS   int64  `json:"duration_ms"`
	ToolCalls    int    `json:"tool_calls"`
	RepairRounds int    `json:"repair_rounds"`
	LimitHit     string `json:"limit_hit"`
	PromptTokens int    `json:"prompt_tokens"`
	OutputTokens int    `json:"output_tokens"`
	Violations   int    `json:"violations"`
	ErrorClass   string `json:"error_class"`
}

// Sink receives privacy-safe operational events.
type Sink interface {
	Record(context.Context, Event)
}

// SlogSink writes events as structured JSON through slog.
type SlogSink struct {
	Logger *slog.Logger
}

// Record emits one privacy-safe structured operational event.
func (s SlogSink) Record(ctx context.Context, event Event) {
	logger := s.Logger
	if logger == nil {
		logger = slog.Default()
	}
	logger.InfoContext(ctx, event.Event,
		"service", "ai-travel-planner",
		"event", event.Event,
		"run_id", event.RunID,
		"operation", event.Operation,
		"status", event.Status,
		"duration_ms", event.DurationMS,
		"tool_calls", event.ToolCalls,
		"repair_rounds", event.RepairRounds,
		"limit_hit", event.LimitHit,
		"prompt_tokens", event.PromptTokens,
		"output_tokens", event.OutputTokens,
		"violations", event.Violations,
		"error_class", event.ErrorClass,
	)
}

// NewRunID returns a cryptographically random opaque run identifier.
func NewRunID() (string, error) {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", fmt.Errorf("generate run ID: %w", err)
	}
	return hex.EncodeToString(b[:]), nil
}

// WithRunID propagates an opaque run ID through backend operations.
func WithRunID(ctx context.Context, runID string) context.Context {
	return context.WithValue(ctx, contextKey{}, runID)
}

// RunID returns the context run ID, falling back to a caller-provided ID.
func RunID(ctx context.Context, fallback string) string {
	if runID, ok := ctx.Value(contextKey{}).(string); ok && runID != "" {
		return runID
	}
	return fallback
}
