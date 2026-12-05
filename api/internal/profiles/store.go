package profiles

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
)

// Migration creates the account-linked profile table.
const Migration = `
CREATE TABLE IF NOT EXISTS account_profiles (
    account_id text PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    interests jsonb NOT NULL DEFAULT '[]'::jsonb,
    CHECK (jsonb_typeof(interests) = 'array')
);
`

// ErrInvalidAccountID indicates a missing trusted account ID.
var ErrInvalidAccountID = errors.New("invalid account id")

// Store persists profiles in PostgreSQL.
type Store struct {
	db *sql.DB
}

// New creates a profile store backed by db.
func New(db *sql.DB) *Store {
	return &Store{db: db}
}

// Get returns an empty profile when the account has no saved interests.
func (s *Store) Get(ctx context.Context, accountID string) (Profile, error) {
	if accountID == "" {
		return Profile{}, ErrInvalidAccountID
	}
	profile := Profile{ID: accountID, Interests: []string{}}
	var data []byte
	err := s.db.QueryRowContext(ctx, `SELECT interests FROM account_profiles WHERE account_id = $1`, accountID).Scan(&data)
	if errors.Is(err, sql.ErrNoRows) {
		return profile, nil
	}
	if err != nil {
		return Profile{}, err
	}
	if err := json.Unmarshal(data, &profile.Interests); err != nil {
		return Profile{}, err
	}
	if profile.Interests == nil {
		profile.Interests = []string{}
	}
	return profile, nil
}

// ReplaceInterests atomically replaces an account's persisted interests.
func (s *Store) ReplaceInterests(ctx context.Context, accountID string, interests []string) (Profile, error) {
	if accountID == "" {
		return Profile{}, ErrInvalidAccountID
	}
	normalized, err := NormalizeInterests(interests)
	if err != nil {
		return Profile{}, err
	}
	data, err := json.Marshal(normalized)
	if err != nil {
		return Profile{}, err
	}
	var stored []byte
	err = s.db.QueryRowContext(ctx, `
		INSERT INTO account_profiles (account_id, interests)
		VALUES ($1, $2::jsonb)
		ON CONFLICT (account_id) DO UPDATE SET interests = EXCLUDED.interests
		RETURNING interests`, accountID, data).Scan(&stored)
	if err != nil {
		return Profile{}, err
	}
	if err := json.Unmarshal(stored, &normalized); err != nil {
		return Profile{}, err
	}
	if normalized == nil {
		normalized = []string{}
	}
	return Profile{ID: accountID, Interests: normalized}, nil
}
