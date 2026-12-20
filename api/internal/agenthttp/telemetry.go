package agenthttp

import (
	"context"
	"errors"
	"log/slog"
)

type runIDContextKey struct{}

func withRunID(ctx context.Context, runID string) context.Context {
	return context.WithValue(ctx, runIDContextKey{}, runID)
}

const (
	errorClassRateLimit  = "rate_limit"
	errorClassTimeout    = "timeout"
	errorClassProvider   = "provider_error"
	errorClassValidation = "validation"
	errorClassInternal   = "internal"
)

func classifyAgentError(err error) string {
	if err == nil {
		return ""
	}
	if errors.Is(err, context.DeadlineExceeded) || errors.Is(err, context.Canceled) {
		return errorClassTimeout
	}
	if errors.Is(err, ErrToolUnavailable) || errors.Is(err, ErrUnknownParticipant) {
		return errorClassValidation
	}
	return errorClassProvider
}

func (s SlogTelemetrySink) emit(ctx context.Context, eventName string, event TelemetryEvent) {
	logger := s.Logger
	if logger == nil {
		logger = slogDefault()
	}
	logger.InfoContext(ctx, eventName,
		"service", "ai-travel-planner",
		"event", eventName,
		"run_id", event.RunID,
		"operation", event.Operation,
		"status", event.Status,
		"duration_ms", event.Duration.Milliseconds(),
		"tool_calls", event.ToolCalls,
		"repair_rounds", event.RepairRounds,
		"limit_hit", event.LimitHit,
		"prompt_tokens", event.PromptTokens,
		"output_tokens", event.OutputTokens,
		"error_class", event.ErrorClass,
	)
}

func slogDefault() *slog.Logger { return slog.Default() }

func boundedErrorClass(err error) string {
	return classifyAgentError(err)
}
