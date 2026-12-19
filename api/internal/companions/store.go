package companions

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"errors"
)

// DB is the database subset required by StoreDB.
type DB interface {
	QueryContext(context.Context, string, ...any) (*sql.Rows, error)
	QueryRowContext(context.Context, string, ...any) *sql.Row
}

// StoreDB persists companion data in PostgreSQL.
type StoreDB struct{ db DB }

// NewStore creates a PostgreSQL companion store.
func NewStore(db DB) *StoreDB { return &StoreDB{db: db} }

func companionAlias() (string, error) {
	var raw [8]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", err
	}
	return "companion-" + hex.EncodeToString(raw[:]), nil
}

// SetOptIn stores the actor's opt-in choice.
func (s *StoreDB) SetOptIn(ctx context.Context, actor string, optIn bool) error {
	if actor == "" {
		return errors.New("invalid actor")
	}
	alias, err := companionAlias()
	if err != nil {
		return err
	}
	var stored string
	err = s.db.QueryRowContext(ctx, `
		INSERT INTO companion_preferences (account_id, public_alias, opted_in)
		VALUES ($1, $2, $3)
		ON CONFLICT (account_id) DO UPDATE SET opted_in = EXCLUDED.opted_in
		RETURNING account_id`, actor, alias, optIn).Scan(&stored)
	return err
}

// List returns opted-in peers without personal identifiers.
func (s *StoreDB) List(ctx context.Context, actor string) ([]Candidate, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT peer.public_alias,
		       COALESCE((
			SELECT count(*) FROM jsonb_array_elements_text(COALESCE(me.interests, '[]'::jsonb)) mine
			JOIN jsonb_array_elements_text(COALESCE(peer_profile.interests, '[]'::jsonb)) theirs
			  ON lower(mine.value) = lower(theirs.value)
		), 0)::int AS shared_interests
		FROM companion_preferences peer
		LEFT JOIN account_profiles peer_profile ON peer_profile.account_id = peer.account_id
		JOIN companion_preferences requester ON requester.account_id = $1 AND requester.opted_in
		LEFT JOIN account_profiles me ON me.account_id = $1
		WHERE peer.opted_in AND peer.account_id <> $1
		ORDER BY peer.public_alias`, actor)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	result := []Candidate{}
	for rows.Next() {
		var candidate Candidate
		if err := rows.Scan(&candidate.Alias, &candidate.SharedInterests); err != nil {
			return nil, err
		}
		result = append(result, candidate)
	}
	return result, rows.Err()
}
