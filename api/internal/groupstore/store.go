// Package groupstore persists group budgets in PostgreSQL.
package groupstore

import (
	"context"
	"database/sql"
	"errors"

	"github.com/thinhduyng/ai-travel-planner/api/internal/groups"
)

// DB is implemented by *sql.DB and *sql.Conn.
type DB interface {
	QueryContext(context.Context, string, ...any) (*sql.Rows, error)
	QueryRowContext(context.Context, string, ...any) *sql.Row
}

// Store persists groups. Actor IDs must be trusted.
type Store struct{ db DB }

// New creates a store; the caller owns the connection.
func New(db DB) *Store { return &Store{db: db} }

// Create atomically creates a group and its initial members.
func (s *Store) Create(ctx context.Context, id string, members []string, capVND int64) error {
	if id == "" || len(members) == 0 || capVND < 0 {
		return groups.ErrInvalid
	}
	seen := make(map[string]bool, len(members))
	for _, member := range members {
		if member == "" || seen[member] {
			return groups.ErrInvalid
		}
		seen[member] = true
	}
	var created bool
	err := s.db.QueryRowContext(ctx, `WITH inserted AS (
 INSERT INTO groups (id, cap_vnd) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING RETURNING id
 ), members AS (
 INSERT INTO group_members (group_id, member_id) SELECT inserted.id, m FROM inserted CROSS JOIN unnest($3::text[]) AS m
 ) SELECT EXISTS (SELECT 1 FROM inserted)`, id, capVND, members).Scan(&created)
	if err != nil {
		return err
	}
	if !created {
		return groups.ErrExists
	}
	return nil
}

// Get returns an independent snapshot to a group member.
func (s *Store) Get(ctx context.Context, id, actor string) (groups.Group, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT g.cap_vnd, EXISTS (SELECT 1 FROM group_members WHERE group_id = g.id AND member_id = $2), m.member_id, m.cap_vnd
 FROM groups g LEFT JOIN group_members m ON m.group_id = g.id WHERE g.id = $1`, id, actor)
	if err != nil {
		return groups.Group{}, err
	}
	defer func() { _ = rows.Close() }()
	result := groups.Group{Members: make(map[string]*int64)}
	found := false
	for rows.Next() {
		found = true
		var allowed bool
		var member sql.NullString
		var personalCap sql.NullInt64
		if err := rows.Scan(&result.CapVND, &allowed, &member, &personalCap); err != nil {
			return groups.Group{}, err
		}
		if !allowed {
			return groups.Group{}, groups.ErrForbidden
		}
		if member.Valid {
			if personalCap.Valid {
				value := personalCap.Int64
				result.Members[member.String] = &value
			} else {
				result.Members[member.String] = nil
			}
		}
	}
	if err := rows.Err(); err != nil {
		return groups.Group{}, err
	}
	if !found {
		return groups.Group{}, groups.ErrNotFound
	}
	return result, nil
}

// SetGroupCap allows any member to update the total cap.
func (s *Store) SetGroupCap(ctx context.Context, id, actor string, capVND int64) error {
	return s.setCap(ctx, id, actor, actor, capVND, false)
}

// SetPersonalCap permits members to update only their own cap.
func (s *Store) SetPersonalCap(ctx context.Context, id, actor, member string, capVND int64) error {
	return s.setCap(ctx, id, actor, member, capVND, true)
}

func (s *Store) setCap(ctx context.Context, id, actor, member string, capVND int64, personal bool) error {
	query := `WITH target AS (SELECT id FROM groups WHERE id = $1), authorized AS (
 SELECT group_id FROM group_members WHERE group_id = $1 AND member_id = $2 AND $2 = $3
 ), updated AS (
 UPDATE groups SET cap_vnd = $4 WHERE id IN (SELECT id FROM target) AND EXISTS (SELECT 1 FROM authorized) AND $4 >= 0 RETURNING id
 ) SELECT EXISTS (SELECT 1 FROM target), EXISTS (SELECT 1 FROM authorized), EXISTS (SELECT 1 FROM updated)`
	if personal {
		query = `WITH target AS (SELECT id FROM groups WHERE id = $1), authorized AS (
 SELECT group_id FROM group_members WHERE group_id = $1 AND member_id = $2 AND $2 = $3
 ), updated AS (
 UPDATE group_members SET cap_vnd = $4 WHERE group_id = $1 AND member_id = $2 AND EXISTS (SELECT 1 FROM authorized) AND $4 >= 0 RETURNING group_id
 ) SELECT EXISTS (SELECT 1 FROM target), EXISTS (SELECT 1 FROM authorized), EXISTS (SELECT 1 FROM updated)`
	}
	var exists, allowed, updated bool
	err := s.db.QueryRowContext(ctx, query, id, actor, member, capVND).Scan(&exists, &allowed, &updated)
	if err != nil {
		return err
	}
	if !exists {
		return groups.ErrNotFound
	}
	if !allowed {
		return groups.ErrForbidden
	}
	if !updated && capVND < 0 {
		return groups.ErrInvalid
	}
	if !updated {
		return errors.New("group cap update failed")
	}
	return nil
}
