//nolint:revive // PA5 wire types are documented by the endpoint contract.
package placeactivity

import "context"

type WantToGo struct {
	ID      string `json:"id"`
	ActorID string `json:"-"`
	PlaceID string `json:"place_id"`
}

type CheckIn struct {
	ID      string `json:"id"`
	ActorID string `json:"-"`
	PlaceID string `json:"place_id"`
}

type Review struct {
	ID      string `json:"id"`
	ActorID string `json:"-"`
	PlaceID string `json:"place_id"`
	Stars   int    `json:"stars"`
	Text    string `json:"text"`
}

type Store interface {
	AddWantToGo(context.Context, string, string) (WantToGo, error)
	ListWantToGo(context.Context, string) ([]WantToGo, error)
	AddCheckIn(context.Context, string, string) (CheckIn, error)
	ListCheckIns(context.Context, string) ([]CheckIn, error)
	AddReview(context.Context, string, string, int, string) (Review, error)
	ListReviews(context.Context, string) ([]Review, error)
	DeleteReview(context.Context, string) error
}
