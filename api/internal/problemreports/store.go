//nolint:revive // PA5 persistence methods mirror the Store contract.
package problemreports

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"errors"
)

type DB interface {
	QueryContext(context.Context, string, ...any) (*sql.Rows, error)
	QueryRowContext(context.Context, string, ...any) *sql.Row
}

type StoreDB struct{ db DB }

func NewStore(db DB) *StoreDB { return &StoreDB{db: db} }

func reportID() (string, error) {
	var raw [16]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", err
	}
	return hex.EncodeToString(raw[:]), nil
}

func (s *StoreDB) Create(ctx context.Context, actor, runID, placeID, category, details string) (Report, error) {
	if actor == "" || !validRunID(runID) || len(placeID) > 64 || !validCategory(category) || len(details) > 1000 {
		return Report{}, errors.New("invalid problem report")
	}
	id, err := reportID()
	if err != nil {
		return Report{}, err
	}
	var stored Report
	err = s.db.QueryRowContext(ctx, `
		INSERT INTO problem_reports (id, actor_id, run_id, place_id, category, details)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id, run_id, place_id, category, details`, id, actor, runID, placeID, category, details).
		Scan(&stored.ID, &stored.RunID, &stored.PlaceID, &stored.Category, &stored.Details)
	if err != nil {
		return Report{}, err
	}
	stored.ActorID = actor
	return stored, nil
}

func (s *StoreDB) List(ctx context.Context, actor string) ([]Report, error) {
	return s.list(ctx, `WHERE actor_id = $1`, actor)
}

func (s *StoreDB) ListAll(ctx context.Context) ([]Report, error) {
	return s.list(ctx, "", nil)
}

func (s *StoreDB) list(ctx context.Context, clause string, arg any) ([]Report, error) {
	query := `SELECT id, run_id, place_id, category, details FROM problem_reports ` + clause + ` ORDER BY created_at, id`
	var (
		rows *sql.Rows
		err  error
	)
	if clause == "" {
		rows, err = s.db.QueryContext(ctx, query)
	} else {
		rows, err = s.db.QueryContext(ctx, query, arg)
	}
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	reports := []Report{}
	for rows.Next() {
		var report Report
		if err := rows.Scan(&report.ID, &report.RunID, &report.PlaceID, &report.Category, &report.Details); err != nil {
			return nil, err
		}
		reports = append(reports, report)
	}
	return reports, rows.Err()
}
