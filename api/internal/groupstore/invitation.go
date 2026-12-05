package groupstore

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"errors"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/groups"
)

// CreateInvitation creates a single-use invitation for a group member's trusted actor ID.
func (s *Store) CreateInvitation(ctx context.Context, id, actor string, expiresAt time.Time) (string, error) {
	if id == "" || actor == "" || !expiresAt.After(time.Now()) {
		return "", groups.ErrInvalid
	}
	var random [32]byte
	if _, err := rand.Read(random[:]); err != nil {
		return "", err
	}
	token := base64.RawURLEncoding.EncodeToString(random[:])
	hash := sha256.Sum256([]byte(token))
	var exists, allowed, inserted bool
	err := s.db.QueryRowContext(ctx, `WITH target AS (SELECT id FROM groups WHERE id = $1), authorized AS (
 SELECT group_id FROM group_members WHERE group_id = $1 AND member_id = $2
 ), inserted AS (
 INSERT INTO group_invitations (token_hash, group_id, expires_at)
 SELECT $3, id, $4 FROM target WHERE EXISTS (SELECT 1 FROM authorized) AND $4 > now() RETURNING group_id
 ) SELECT EXISTS (SELECT 1 FROM target), EXISTS (SELECT 1 FROM authorized), EXISTS (SELECT 1 FROM inserted)`, id, actor, hash[:], expiresAt).Scan(&exists, &allowed, &inserted)
	if err != nil {
		return "", err
	}
	if !exists {
		return "", groups.ErrNotFound
	}
	if !allowed {
		return "", groups.ErrForbidden
	}
	if !inserted {
		return "", groups.ErrInvalid
	}
	return token, nil
}

// RedeemInvitation adds the trusted actor to the group and consumes the token atomically.
func (s *Store) RedeemInvitation(ctx context.Context, token, actor string) (string, error) {
	if token == "" || actor == "" {
		return "", groups.ErrInvalid
	}
	hash := sha256.Sum256([]byte(token))
	var id string
	err := s.db.QueryRowContext(ctx, `WITH consumed AS (
 UPDATE group_invitations SET consumed_at = clock_timestamp()
 WHERE token_hash = $1 AND consumed_at IS NULL AND expires_at > clock_timestamp() RETURNING group_id
 ), added AS (
 INSERT INTO group_members (group_id, member_id) SELECT group_id, $2 FROM consumed
 ON CONFLICT (group_id, member_id) DO NOTHING RETURNING group_id
 ) SELECT group_id FROM consumed`, hash[:], actor).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return "", groups.ErrInvalid
	}
	if err != nil {
		return "", err
	}
	return id, nil
}
