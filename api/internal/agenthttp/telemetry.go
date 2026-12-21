package agenthttp

import (
	"context"
	"errors"
	"log/slog"
	"strings"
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

	// Gemini Flash Lite per-token USD rates for operational spend tracking.
	inputUSDPerMillionTokens  = 0.10
	outputUSDPerMillionTokens = 0.40
)

func estimateCostUSD(promptTokens, outputTokens int) float64 {
	if promptTokens <= 0 && outputTokens <= 0 {
		return 0
	}
	return (float64(promptTokens)*inputUSDPerMillionTokens + float64(outputTokens)*outputUSDPerMillionTokens) / 1_000_000.0
}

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
	if strings.Contains(err.Error(), "status 429") || strings.Contains(strings.ToLower(err.Error()), "rate limit") {
		return errorClassRateLimit
	}
	return errorClassProvider
}

func (s SlogTelemetrySink) emit(ctx context.Context, eventName string, event TelemetryEvent) {
	logger := s.Logger
	if logger == nil {
		logger = slogDefault()
	}
	args := []any{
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
		"cost_usd", event.CostUSD,
		"error_class", event.ErrorClass,
	}
	if event.Model != "" {
		args = append(args, "model", event.Model)
	}
	if event.StructureValid != nil {
		args = append(args, "structure_valid", *event.StructureValid)
	}
	logger.InfoContext(ctx, eventName, args...)
}

func slogDefault() *slog.Logger { return slog.Default() }

func boundedErrorClass(err error) string {
	return classifyAgentError(err)
}
