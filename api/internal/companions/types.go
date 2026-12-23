// Package companions provides privacy-safe opt-in travel companion discovery.
package companions

import (
	"context"
	"errors"
)

// ErrNotFound indicates an unknown companion alias.
var ErrNotFound = errors.New("companion not found")

// Candidate is an opaque companion suggestion with a compatibility score.
type Candidate struct {
	Alias           string `json:"alias"`
	SharedInterests int    `json:"shared_interests"`
	MatchScore      int    `json:"match_score"`
	MatchReason     string `json:"match_reason,omitempty"`
}

// Report records a safety report against an opaque companion alias.
type Report struct {
	ID          string `json:"id"`
	TargetAlias string `json:"target_alias"`
	Reason      string `json:"reason"`
}

// MatchScorer computes a compatibility score from interests only. It must not
// receive account IDs, aliases, names, emails, or any other identity data.
type MatchScorer interface {
	Score(context.Context, []string, []string) (int, string, error)
}

// Store persists companion preferences, blocks, reports, and suggestions.
type Store interface {
	GetOptIn(context.Context, string) (bool, error)
	SetOptIn(context.Context, string, bool) error
	List(context.Context, string) ([]Candidate, error)
	Block(context.Context, string, string) error
	Report(context.Context, string, string, string) (Report, error)
}
