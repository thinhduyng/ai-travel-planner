//nolint:revive // PA5 wire types are documented by the endpoint contract.
package problemreports

import "context"

type Report struct {
	ID       string `json:"id"`
	ActorID  string `json:"-"`
	RunID    string `json:"run_id"`
	PlaceID  string `json:"place_id,omitempty"`
	Category string `json:"category"`
	Details  string `json:"details"`
}

type Store interface {
	Create(context.Context, string, string, string, string, string) (Report, error)
	List(context.Context, string) ([]Report, error)
	ListAll(context.Context) ([]Report, error)
}
