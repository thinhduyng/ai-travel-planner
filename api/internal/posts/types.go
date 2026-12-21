//nolint:revive // PA5 wire types are documented by the endpoint contract.
package posts

import (
	"context"
	"errors"
)

type Kind string

const (
	KindMoment     Kind = "moment"
	KindPromotion  Kind = "promotion"
	StatusPending       = "pending"
	StatusApproved      = "approved"
)

type Post struct {
	ID           string `json:"id"`
	ActorID      string `json:"-"`
	Kind         Kind   `json:"kind"`
	Text         string `json:"text"`
	Status       string `json:"status"`
	LikeCount    int    `json:"like_count"`
	CommentCount int    `json:"comment_count"`
	LikedByMe    bool   `json:"liked_by_me"`
}

type Comment struct {
	ID      string `json:"id"`
	ActorID string `json:"-"`
	PostID  string `json:"post_id"`
	Text    string `json:"text"`
}

type Store interface {
	Create(context.Context, string, Kind, string) (Post, error)
	Approve(context.Context, string) error
	Feed(context.Context, string) ([]Post, error)
	ListPending(context.Context) ([]Post, error)
	ToggleLike(context.Context, string, string) error
	CreateComment(context.Context, string, string, string) (Comment, error)
	Comments(context.Context, string) ([]Comment, error)
}

var ErrNotFound = errors.New("post not found")
