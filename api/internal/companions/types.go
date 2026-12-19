// Package companions provides privacy-safe opt-in travel companion discovery.
package companions

import "context"

// Candidate is an opaque companion suggestion.
type Candidate struct {
	Alias           string `json:"alias"`
	SharedInterests int    `json:"shared_interests"`
}

// Store persists companion preferences and suggestions.
type Store interface {
	SetOptIn(context.Context, string, bool) error
	List(context.Context, string) ([]Candidate, error)
}
