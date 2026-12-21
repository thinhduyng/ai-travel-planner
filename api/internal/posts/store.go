//nolint:revive // PA5 persistence methods mirror the Store contract.
package posts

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

func postID() (string, error) {
	var raw [16]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", err
	}
	return hex.EncodeToString(raw[:]), nil
}

func (s *StoreDB) Create(ctx context.Context, actor string, kind Kind, text string) (Post, error) {
	if actor == "" || text == "" || len(text) > 1000 || (kind != KindMoment && kind != KindPromotion) {
		return Post{}, errors.New("invalid post")
	}
	id, err := postID()
	if err != nil {
		return Post{}, err
	}
	status := StatusPending
	if kind == KindMoment {
		status = StatusApproved
	}
	var post Post
	err = s.db.QueryRowContext(ctx, `
		INSERT INTO posts (id, actor_id, kind, text_body, status)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING id, kind, text_body, status`, id, actor, kind, text, status).
		Scan(&post.ID, &post.Kind, &post.Text, &post.Status)
	if err != nil {
		return Post{}, err
	}
	post.ActorID = actor
	return post, nil
}

func (s *StoreDB) Approve(ctx context.Context, id string) error {
	var updated bool
	err := s.db.QueryRowContext(ctx, `UPDATE posts SET status = 'approved' WHERE id = $1 AND kind = 'promotion' RETURNING true`, id).Scan(&updated)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	}
	return err
}

func (s *StoreDB) Feed(ctx context.Context, actor string) ([]Post, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT p.id, p.actor_id, p.kind, p.text_body, p.status,
		       (SELECT count(*) FROM post_likes l WHERE l.post_id = p.id)::int AS like_count,
		       (SELECT count(*) FROM post_comments c WHERE c.post_id = p.id)::int AS comment_count,
		       EXISTS (SELECT 1 FROM post_likes l WHERE l.post_id = p.id AND l.actor_id = $1) AS liked_by_me
		FROM posts p
		WHERE p.status = 'approved'
		ORDER BY p.created_at DESC, p.id DESC`, actor)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	result := []Post{}
	for rows.Next() {
		var post Post
		if err := rows.Scan(&post.ID, &post.ActorID, &post.Kind, &post.Text, &post.Status, &post.LikeCount, &post.CommentCount, &post.LikedByMe); err != nil {
			return nil, err
		}
		result = append(result, post)
	}
	return result, rows.Err()
}

func (s *StoreDB) ListPending(ctx context.Context) ([]Post, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT id, actor_id, kind, text_body, status
		FROM posts
		WHERE kind = 'promotion' AND status = 'pending'
		ORDER BY created_at, id`)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	result := []Post{}
	for rows.Next() {
		var post Post
		if err := rows.Scan(&post.ID, &post.ActorID, &post.Kind, &post.Text, &post.Status); err != nil {
			return nil, err
		}
		result = append(result, post)
	}
	return result, rows.Err()
}

func (s *StoreDB) ToggleLike(ctx context.Context, actor, postID string) error {
	var targetExists, changed bool
	err := s.db.QueryRowContext(ctx, `
		WITH target AS (
			SELECT 1 FROM posts WHERE id = $1 AND status = 'approved'
		), removed AS (
			DELETE FROM post_likes
			WHERE post_id = $1 AND actor_id = $2 AND EXISTS (SELECT 1 FROM target)
			RETURNING 1
		), added AS (
			INSERT INTO post_likes (post_id, actor_id)
			SELECT $1, $2 FROM target
			WHERE NOT EXISTS (SELECT 1 FROM removed)
			ON CONFLICT DO NOTHING RETURNING 1
		)
		SELECT EXISTS (SELECT 1 FROM target),
		       EXISTS (SELECT 1 FROM removed) OR EXISTS (SELECT 1 FROM added)`, postID, actor).
		Scan(&targetExists, &changed)
	if err != nil {
		return err
	}
	if !targetExists {
		return ErrNotFound
	}
	return nil
}

func (s *StoreDB) CreateComment(ctx context.Context, actor, commentPostID, text string) (Comment, error) {
	if actor == "" || text == "" || len(text) > 500 {
		return Comment{}, errors.New("invalid comment")
	}
	id, err := postID()
	if err != nil {
		return Comment{}, err
	}
	var comment Comment
	err = s.db.QueryRowContext(ctx, `
		INSERT INTO post_comments (id, post_id, actor_id, text_body)
		SELECT $1, id, $2, $3 FROM posts WHERE id = $4 AND status = 'approved'
		RETURNING id, post_id, actor_id, text_body`, id, actor, text, commentPostID).Scan(
		&comment.ID, &comment.PostID, &comment.ActorID, &comment.Text)
	if errors.Is(err, sql.ErrNoRows) {
		return Comment{}, ErrNotFound
	}
	return comment, err
}

func (s *StoreDB) Comments(ctx context.Context, postID string) ([]Comment, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT c.id, c.post_id, c.actor_id, c.text_body
		FROM post_comments c JOIN posts p ON p.id = c.post_id
		WHERE c.post_id = $1 AND p.status = 'approved'
		ORDER BY c.created_at, c.id`, postID)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	result := []Comment{}
	for rows.Next() {
		var comment Comment
		if err := rows.Scan(&comment.ID, &comment.PostID, &comment.ActorID, &comment.Text); err != nil {
			return nil, err
		}
		result = append(result, comment)
	}
	return result, rows.Err()
}
