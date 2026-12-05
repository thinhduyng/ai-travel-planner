// Package profiles persists the authenticated account's travel interests.
package profiles

import (
	"context"
	"errors"
	"strings"
	"unicode/utf8"
)

// The maximum number of interests and Unicode characters accepted per value.
const (
	MaxInterests     = 10
	MaxInterestRunes = 30
)

// ErrInvalidInterests indicates an invalid interest list.
var ErrInvalidInterests = errors.New("invalid interests")

// Profile contains the session account's persisted preferences.
type Profile struct {
	ID        string   `json:"id"`
	Interests []string `json:"interests"`
}

// Reader retrieves profiles using a trusted account ID.
type Reader interface {
	Get(ctx context.Context, accountID string) (Profile, error)
}

// NormalizeInterests trims values and rejects empty, duplicate or oversized lists.
func NormalizeInterests(interests []string) ([]string, error) {
	if len(interests) > MaxInterests {
		return nil, ErrInvalidInterests
	}
	normalized := make([]string, 0, len(interests))
	seen := make(map[string]struct{}, len(interests))
	for _, interest := range interests {
		interest = strings.TrimSpace(interest)
		if interest == "" || utf8.RuneCountInString(interest) > MaxInterestRunes {
			return nil, ErrInvalidInterests
		}
		key := strings.ToLower(interest)
		if _, ok := seen[key]; ok {
			return nil, ErrInvalidInterests
		}
		seen[key] = struct{}{}
		normalized = append(normalized, interest)
	}
	return normalized, nil
}
