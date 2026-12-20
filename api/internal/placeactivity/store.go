//nolint:revive // PA5 persistence methods mirror the Store contract.
package placeactivity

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

func newID() (string, error) {
	var raw [16]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", err
	}
	return hex.EncodeToString(raw[:]), nil
}

func (s *StoreDB) AddWantToGo(ctx context.Context, actor, placeID string) (WantToGo, error) {
	if actor == "" || placeID == "" {
		return WantToGo{}, errors.New("invalid want-to-go")
	}
	id, err := newID()
	if err != nil {
		return WantToGo{}, err
	}
	var storedID string
	err = s.db.QueryRowContext(ctx, `
		INSERT INTO want_to_go (id, actor_id, place_id) VALUES ($1, $2, $3)
		ON CONFLICT (actor_id, place_id) DO UPDATE SET place_id = EXCLUDED.place_id
		RETURNING id`, id, actor, placeID).Scan(&storedID)
	if err != nil {
		return WantToGo{}, err
	}
	return WantToGo{ID: storedID, ActorID: actor, PlaceID: placeID}, nil
}

func (s *StoreDB) ListWantToGo(ctx context.Context, actor string) ([]WantToGo, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT id, place_id FROM want_to_go WHERE actor_id = $1 ORDER BY created_at, id`, actor)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	items := []WantToGo{}
	for rows.Next() {
		var item WantToGo
		if err := rows.Scan(&item.ID, &item.PlaceID); err != nil {
			return nil, err
		}
		item.ActorID = actor
		items = append(items, item)
	}
	return items, rows.Err()
}

func (s *StoreDB) AddCheckIn(ctx context.Context, actor, placeID string) (CheckIn, error) {
	if actor == "" || placeID == "" {
		return CheckIn{}, errors.New("invalid check-in")
	}
	id, err := newID()
	if err != nil {
		return CheckIn{}, err
	}
	var storedID string
	err = s.db.QueryRowContext(ctx, `
		INSERT INTO place_check_ins (id, actor_id, place_id) VALUES ($1, $2, $3)
		ON CONFLICT (actor_id, place_id) DO UPDATE SET place_id = EXCLUDED.place_id
		RETURNING id`, id, actor, placeID).Scan(&storedID)
	if err != nil {
		return CheckIn{}, err
	}
	return CheckIn{ID: storedID, ActorID: actor, PlaceID: placeID}, nil
}

func (s *StoreDB) ListCheckIns(ctx context.Context, actor string) ([]CheckIn, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT id, place_id FROM place_check_ins WHERE actor_id = $1 ORDER BY checked_in_at, id`, actor)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	items := []CheckIn{}
	for rows.Next() {
		var item CheckIn
		if err := rows.Scan(&item.ID, &item.PlaceID); err != nil {
			return nil, err
		}
		item.ActorID = actor
		items = append(items, item)
	}
	return items, rows.Err()
}

func (s *StoreDB) AddReview(ctx context.Context, actor, placeID string, stars int, text string) (Review, error) {
	if actor == "" || placeID == "" || stars < 1 || stars > 5 {
		return Review{}, errors.New("invalid review")
	}
	id, err := newID()
	if err != nil {
		return Review{}, err
	}
	var storedID string
	err = s.db.QueryRowContext(ctx, `
		WITH checked AS (
			SELECT 1 FROM place_check_ins WHERE actor_id = $2 AND place_id = $3
		), inserted AS (
			INSERT INTO place_reviews (id, actor_id, place_id, stars, review_text)
			SELECT $1, $2, $3, $4, $5 WHERE EXISTS (SELECT 1 FROM checked)
			RETURNING id
		) SELECT id FROM inserted`, id, actor, placeID, stars, text).Scan(&storedID)
	if errors.Is(err, sql.ErrNoRows) {
		return Review{}, ErrForbidden
	}
	if err != nil {
		return Review{}, err
	}
	return Review{ID: storedID, ActorID: actor, PlaceID: placeID, Stars: stars, Text: text}, nil
}

func (s *StoreDB) DeleteReview(ctx context.Context, id string) error {
	var deleted bool
	if err := s.db.QueryRowContext(ctx, `DELETE FROM place_reviews WHERE id = $1 RETURNING true`, id).Scan(&deleted); errors.Is(err, sql.ErrNoRows) {
		return sql.ErrNoRows
	} else if err != nil {
		return err
	}
	if !deleted {
		return sql.ErrNoRows
	}
	return nil
}

func (s *StoreDB) ListReviews(ctx context.Context, placeID string) ([]Review, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT id, actor_id, place_id, stars, review_text FROM place_reviews WHERE place_id = $1 ORDER BY created_at, id`, placeID)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	items := []Review{}
	for rows.Next() {
		var item Review
		if err := rows.Scan(&item.ID, &item.ActorID, &item.PlaceID, &item.Stars, &item.Text); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}
