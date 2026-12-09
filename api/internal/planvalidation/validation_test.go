package planvalidation

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/groups"
	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
	"github.com/thinhduyng/ai-travel-planner/api/internal/weather"
)

func TestCandidateValidationFailsClosed(t *testing.T) {
	var service *Service
	if service.ValidCandidate("a") || (&Service{}).ValidCandidate("a") {
		t.Fatal("missing catalog accepted")
	}
	dir := t.TempDir()
	for name, data := range map[string]string{
		"places.json":     `[{"id":"ok","ticket_price_vnd":0,"opening_hours":{"mon":[["09:00","17:00"]]}},{"id":"nomenu","ticket_price_vnd":0,"opening_hours":{"mon":[["09:00","17:00"]]}}]`,
		"menu_items.json": `[{"place_id":"ok","item_id":"x","price_vnd":0}]`,
	} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(data), 0600); err != nil {
			t.Fatal(err)
		}
	}
	catalog, err := places.Load(dir)
	if err != nil {
		t.Fatal(err)
	}
	svc := &Service{Catalog: catalog}
	if !svc.ValidCandidate("ok") || svc.ValidCandidate("nomenu") || svc.ValidCandidate("missing") {
		t.Fatal("candidate eligibility")
	}
}

func TestFinalEditedSchedule(t *testing.T) {
	dir := t.TempDir()
	for name, data := range map[string]string{
		"places.json":     `[{"id":"a","ticket_price_vnd":60,"indoor_outdoor":"outdoor","opening_hours":{"mon":[["09:00","18:00"]]}}]`,
		"menu_items.json": `[{"place_id":"a","item_id":"x","kind":"ticket","price_vnd":60},{"place_id":"a","item_id":"service","kind":"service","price_vnd":1}]`,
	} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(data), 0600); err != nil {
			t.Fatal(err)
		}
	}
	catalog, err := places.Load(dir)
	if err != nil {
		t.Fatal(err)
	}
	at := time.Date(2026, 12, 7, 9, 0, 0, 0, time.FixedZone("ICT", 7*3600))
	forecast := weather.Forecast{AsOf: at, Hours: []weather.Hour{{Start: at, RainPercent: 60}}}
	svc := &Service{Catalog: catalog, Now: func() time.Time { return at }, Weather: func(context.Context, string) (weather.Forecast, error) { return forecast, nil }}
	limit := int64(100)
	group := groups.Group{CapVND: 150, Members: map[string]*int64{"alice": &limit, "bob": nil}}
	stop := Stop{PlaceID: "a", Start: at, End: at.Add(time.Hour), Selections: []Selection{{MemberID: "alice", ItemID: "x", Quantity: 1}, {MemberID: "bob", ItemID: "x", Quantity: 1}}}
	result := svc.Validate(context.Background(), group, []Stop{stop}, []string{"a"}, nil)
	if len(result.Violations) != 0 || result.TotalVND != 120 {
		t.Fatalf("valid separate personal and total caps: %+v", result)
	}
	if !svc.ValidCandidate("a") || svc.ValidCandidate("invented") {
		t.Fatal("candidate catalog lookup")
	}
	cases := []struct {
		name, rule string
		change     func()
	}{
		{"missing visitor", "member_selection", func() { stop.Selections = stop.Selections[:1] }},
		{"omitted admission", "admission", func() { stop.Selections[0].ItemID = "service" }},
		{"rain", "rain", func() { forecast.Hours[0].RainPercent = 61 }},
		{"missing forecast", "forecast", func() { forecast.Hours = nil }},
		{"stale forecast", "forecast", func() { forecast.AsOf = at.Add(-25 * time.Hour) }},
		{"wrong item", "spending", func() { stop.Selections[0].ItemID = "invented" }},
		{"untrusted member", "spending", func() { stop.Selections[0].MemberID = "mallory" }},
		{"personal cap", "personal_cap", func() { stop.Selections[0].Quantity = 2 }},
		{"group cap", "group_cap", func() { group.CapVND = 119 }},
		{"removed", "removed", func() {}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			forecast = weather.Forecast{AsOf: at, Hours: []weather.Hour{{Start: at, RainPercent: 60}}}
			group.CapVND = 150
			stop.Selections = []Selection{{MemberID: "alice", ItemID: "x", Quantity: 1}, {MemberID: "bob", ItemID: "x", Quantity: 1}}
			tc.change()
			var removed []string
			if tc.rule == "removed" {
				removed = []string{"a"}
			}
			got := svc.Validate(context.Background(), group, []Stop{stop}, []string{"a"}, removed)
			for _, v := range got.Violations {
				if v.Rule == tc.rule {
					return
				}
			}
			t.Fatalf("missing %s: %+v", tc.rule, got)
		})
	}
	if got := svc.Validate(context.Background(), group, nil, nil, nil); len(got.Violations) == 0 {
		t.Fatal("empty plan accepted")
	}
	if got := svc.Validate(context.Background(), group, []Stop{stop}, []string{"missing"}, nil); len(got.Violations) == 0 {
		t.Fatal("missing pin accepted")
	}
}
