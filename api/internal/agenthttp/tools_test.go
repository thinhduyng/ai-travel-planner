package agenthttp

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/thinhduyng/ai-travel-planner/api/internal/groups"
	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
	"github.com/thinhduyng/ai-travel-planner/api/internal/planvalidation"
	"github.com/thinhduyng/ai-travel-planner/api/internal/profiles"
	"github.com/thinhduyng/ai-travel-planner/api/internal/spending"
)

type toolCatalog struct {
	places     map[string]places.Place
	menu       []places.MenuItem
	candidates []places.Place
}

func (c toolCatalog) Candidates(places.Filter) []places.Place {
	return append([]places.Place(nil), c.candidates...)
}
func (c toolCatalog) Item(placeID, itemID string) (places.MenuItem, bool) {
	for _, item := range c.menu {
		if item.PlaceID == placeID && item.ItemID == itemID {
			return item, true
		}
	}
	return places.MenuItem{}, false
}
func (c toolCatalog) Menu(placeID string) ([]places.MenuItem, bool) {
	if _, ok := c.places[placeID]; !ok {
		return nil, false
	}
	return append([]places.MenuItem(nil), c.menu...), true
}
func (c toolCatalog) Place(id string) (places.Place, bool) {
	place, ok := c.places[id]
	return place, ok
}

type toolProfiles map[string]profiles.Profile

func (p toolProfiles) Get(_ context.Context, id string) (profiles.Profile, error) {
	return p[id], nil
}

type toolValidator struct {
	lastMember string
}

func (v *toolValidator) ValidCandidate(string) bool { return true }
func (v *toolValidator) Validate(_ context.Context, _ groups.Group, stops []planvalidation.Stop, _, _ []string) planvalidation.Result {
	v.lastMember = stops[0].Selections[0].MemberID
	return planvalidation.Result{
		MemberVND:  map[string]int64{"account-1": 125},
		TotalVND:   125,
		Violations: []planvalidation.Violation{{Rule: "personal_cap", StopIndex: -1, MemberID: "account-1"}},
	}
}

func TestScopedToolsTranslateOpaqueAliasWithoutReturningAccountID(t *testing.T) {
	price := 50
	validator := &toolValidator{}
	tools := &scopedTools{
		profiles: toolProfiles{"account-1": {ID: "account-1", Interests: []string{"food"}}},
		catalog: toolCatalog{
			places: map[string]places.Place{"place-1": {ID: "place-1"}},
			menu:   []places.MenuItem{{ItemID: "meal", PlaceID: "place-1", Name: "Meal", PriceVND: &price}},
		},
		validator: validator,
		group:     groups.Group{Members: map[string]*int64{"account-1": nil}},
		aliases:   map[string]string{"traveler-a": "account-1"},
		reverse:   map[string]string{"account-1": "traveler-a"},
		calculateCost: func(_ map[string]*int64, selections []spending.Selection) (spending.Result, error) {
			if len(selections) != 1 || selections[0].MemberID != "account-1" {
				t.Fatalf("cost calculator selections = %#v", selections)
			}
			return spending.Result{MemberVND: map[string]int64{"account-1": 100}, TotalVND: 100}, nil
		},
	}

	profile, err := tools.GetProfile(context.Background(), "traveler-a")
	if err != nil {
		t.Fatal(err)
	}
	if len(profile.Interests) != 1 || profile.Interests[0] != "food" {
		t.Fatalf("profile tool output = %#v", profile)
	}
	encoded, err := json.Marshal(profile)
	if err != nil {
		t.Fatal(err)
	}
	if string(encoded) == "" || contains(string(encoded), "account-1") {
		t.Fatalf("profile tool leaked account ID: %s", encoded)
	}

	cost, err := tools.ComputeCost(context.Background(), []Stop{{
		PlaceID: "place-1",
		Selections: []Selection{{
			ParticipantAlias: "traveler-a",
			ItemID:           "meal",
			Quantity:         2,
		}},
	}})
	if err != nil {
		t.Fatal(err)
	}
	if cost.TotalVND != 100 || cost.MemberVND["traveler-a"] != 100 || cost.MemberVND["account-1"] != 0 {
		t.Fatalf("cost tool output = %#v", cost)
	}

	result, err := tools.ValidatePlan(context.Background(), []Stop{{
		PlaceID: "place-1",
		Selections: []Selection{{
			ParticipantAlias: "traveler-a",
			ItemID:           "meal",
			Quantity:         1,
		}},
	}})
	if err != nil {
		t.Fatal(err)
	}
	if validator.lastMember != "account-1" || result.MemberVND["traveler-a"] != 125 || result.Violations[0].MemberID != "traveler-a" {
		t.Fatalf("validation alias mapping: input=%q result=%#v", validator.lastMember, result)
	}
}

func contains(value, substring string) bool {
	for i := 0; i+len(substring) <= len(value); i++ {
		if value[i:i+len(substring)] == substring {
			return true
		}
	}
	return false
}
