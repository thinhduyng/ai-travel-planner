package agenthttp

import (
	"testing"

	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
)

type tripCatalog struct {
	places map[string]places.Place
}

func (c tripCatalog) Candidates(places.Filter) []places.Place { return nil }
func (c tripCatalog) Item(string, string) (places.MenuItem, bool) {
	return places.MenuItem{}, false
}
func (c tripCatalog) Menu(string) ([]places.MenuItem, bool) { return nil, false }
func (c tripCatalog) Place(id string) (places.Place, bool) {
	place, ok := c.places[id]
	return place, ok
}

func TestValidateTripAcceptsConsecutiveDates(t *testing.T) {
	err := validateTrip(TripRequest{
		Dates:        []string{"2030-07-01", "2030-07-02"},
		DailyStart:   "08:00",
		DailyEnd:     "21:00",
		StartPlaceID: "place-1",
	}, tripCatalog{places: map[string]places.Place{"place-1": {ID: "place-1"}}})
	if err != nil {
		t.Fatalf("validateTrip() error = %v", err)
	}
}

func TestValidateTripRejectsInvalidConstraints(t *testing.T) {
	catalog := tripCatalog{places: map[string]places.Place{"place-1": {ID: "place-1"}}}
	tests := []struct {
		name string
		trip TripRequest
	}{
		{
			name: "gapped dates",
			trip: TripRequest{Dates: []string{"2030-07-01", "2030-07-03"}, DailyStart: "08:00", DailyEnd: "21:00", StartPlaceID: "place-1"},
		},
		{
			name: "invalid time range",
			trip: TripRequest{Dates: []string{"2030-07-01"}, DailyStart: "21:00", DailyEnd: "08:00", StartPlaceID: "place-1"},
		},
		{
			name: "unknown start place",
			trip: TripRequest{Dates: []string{"2030-07-01"}, DailyStart: "08:00", DailyEnd: "21:00", StartPlaceID: "unknown"},
		},
		{
			name: "too many dates",
			trip: TripRequest{Dates: []string{"2030-07-01", "2030-07-02", "2030-07-03", "2030-07-04", "2030-07-05", "2030-07-06", "2030-07-07", "2030-07-08"}, DailyStart: "08:00", DailyEnd: "21:00", StartPlaceID: "place-1"},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if err := validateTrip(tt.trip, catalog); err == nil {
				t.Fatal("validateTrip() error = nil, want invalid trip")
			}
		})
	}
}
