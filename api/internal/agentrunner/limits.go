// Package agentrunner implements the bounded multi-tool travel planning agent.
package agentrunner

import (
	"context"
	"errors"
	"sync"
	"time"
)

const (
	// DefaultMaxRepairRounds caps automatic violation-repair attempts per run.
	DefaultMaxRepairRounds = 2
	// DefaultMaxToolCalls caps total tool invocations per run.
	DefaultMaxToolCalls = 12
	// DefaultMaxDuration caps active elapsed wall-clock time per run.
	DefaultMaxDuration = 90 * time.Second
)

var (
	// ErrRepairLimit indicates the run exhausted its allowed repair rounds.
	ErrRepairLimit = errors.New("repair round limit reached")
	// ErrToolLimit indicates the run exhausted its allowed tool calls.
	ErrToolLimit = errors.New("tool call limit reached")
	// ErrTimeLimit indicates the run exhausted its allowed elapsed duration.
	ErrTimeLimit = errors.New("time limit reached")
	// ErrInvalidModelOutput indicates the model returned JSON that failed schema validation.
	ErrInvalidModelOutput = errors.New("invalid model output schema")
)

// Limits defines the hard execution bounds enforced on every agent run.
type Limits struct {
	MaxRepairRounds int
	MaxToolCalls    int
	MaxDuration     time.Duration
}

// DefaultLimits returns the rubric-mandated execution bounds.
func DefaultLimits() Limits {
	return Limits{
		MaxRepairRounds: DefaultMaxRepairRounds,
		MaxToolCalls:    DefaultMaxToolCalls,
		MaxDuration:     DefaultMaxDuration,
	}
}

func (l Limits) normalized() Limits {
	if l.MaxRepairRounds < 0 {
		l.MaxRepairRounds = DefaultMaxRepairRounds
	}
	if l.MaxToolCalls <= 0 {
		l.MaxToolCalls = DefaultMaxToolCalls
	}
	if l.MaxDuration <= 0 {
		l.MaxDuration = DefaultMaxDuration
	}
	return l
}

// ToolCallRecord logs one actual tool invocation in sequence order.
type ToolCallRecord struct {
	Seq  int    `json:"seq"`
	Tool string `json:"tool"`
	Args any    `json:"args"`
}

// Budget enforces tool-call and elapsed-time limits across one agent run.
type Budget struct {
	mu      sync.Mutex
	limits  Limits
	now     func() time.Time
	started time.Time
	calls   int
	log     []ToolCallRecord
}

// NewBudget starts a fresh execution budget with the given limits and clock.
func NewBudget(limits Limits, now func() time.Time) *Budget {
	if now == nil {
		now = time.Now
	}
	return &Budget{
		limits:  limits.normalized(),
		now:     now,
		started: now(),
		log:     make([]ToolCallRecord, 0, limits.normalized().MaxToolCalls),
	}
}

// CheckTime reports ErrTimeLimit once elapsed time meets or exceeds MaxDuration.
func (b *Budget) CheckTime() error {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.now().Sub(b.started) >= b.limits.MaxDuration {
		return ErrTimeLimit
	}
	return nil
}

// Elapsed returns wall-clock time since the budget started.
func (b *Budget) Elapsed() time.Duration {
	b.mu.Lock()
	defer b.mu.Unlock()
	d := b.now().Sub(b.started)
	if d < 0 {
		return 0
	}
	return d
}

// RemainingCalls returns how many tool calls remain before MaxToolCalls.
func (b *Budget) RemainingCalls() int {
	b.mu.Lock()
	defer b.mu.Unlock()
	rem := b.limits.MaxToolCalls - b.calls
	if rem < 0 {
		return 0
	}
	return rem
}

// ToolCalls returns the total number of tool calls recorded so far.
func (b *Budget) ToolCalls() int {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.calls
}

// Logs returns a copy of all tool calls recorded in sequence order.
func (b *Budget) Logs() []ToolCallRecord {
	b.mu.Lock()
	defer b.mu.Unlock()
	out := make([]ToolCallRecord, len(b.log))
	copy(out, b.log)
	return out
}

// Reserve records a tool call if both time and call limits still allow it.
func (b *Budget) Reserve(tool string, args any) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.now().Sub(b.started) >= b.limits.MaxDuration {
		return ErrTimeLimit
	}
	if b.calls >= b.limits.MaxToolCalls {
		return ErrToolLimit
	}
	b.calls++
	b.log = append(b.log, ToolCallRecord{
		Seq:  b.calls,
		Tool: tool,
		Args: args,
	})
	return nil
}

// DeadlineContext derives a child context bounded by the remaining run duration.
func (b *Budget) DeadlineContext(ctx context.Context) (context.Context, context.CancelFunc) {
	b.mu.Lock()
	remaining := b.limits.MaxDuration - b.now().Sub(b.started)
	b.mu.Unlock()
	if remaining <= 0 {
		cancelled, cancel := context.WithCancel(ctx)
		cancel()
		return cancelled, cancel
	}
	return context.WithTimeout(ctx, remaining)
}
