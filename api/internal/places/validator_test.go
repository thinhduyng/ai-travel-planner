package places

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestTrustedLookup(t *testing.T) {
	c, err := Load(fixture(t, `[{"id":"a"},{"id":"b"}]`, `[{"item_id":"x","place_id":"a","price_vnd":0},{"item_id":"y","place_id":"b","price_vnd":1}]`))
	if err != nil {
		t.Fatal(err)
	}
	if p, ok := c.Place("a"); !ok || p.ID != "a" {
		t.Fatal("missing place")
	}
	if _, ok := c.Place("missing"); ok {
		t.Fatal("invented place")
	}
	if item, ok := c.Item("a", "x"); !ok || item.PlaceID != "a" {
		t.Fatal("missing item")
	}
	if _, ok := c.Item("b", "x"); ok {
		t.Fatal("item belongs to another place")
	}
	if _, ok := c.Item("a", "missing"); ok {
		t.Fatal("invented item")
	}
}

func TestOpenDuring(t *testing.T) {
	p := Place{OpeningHours: map[string][][2]string{"mon": {{"09:00", "12:00"}, {"14:00", "17:00"}}, "sun": {{"22:00", "26:00"}}}}
	loc := time.FixedZone("ICT", 7*3600)
	at := func(day, hour, minute int) time.Time { return time.Date(2026, 12, day, hour, minute, 0, 0, loc) }
	for _, tc := range []struct {
		name       string
		start, end time.Time
		want       bool
	}{
		{"boundaries", at(7, 9, 0), at(7, 12, 0), true},
		{"lunch break", at(7, 11, 0), at(7, 14, 30), false},
		{"after closing", at(7, 16, 0), at(7, 17, 1), false},
		{"overnight sunday rollover", at(6, 23, 0), at(7, 2, 0), true},
		{"previous day overnight", at(7, 0, 30), at(7, 2, 0), true},
		{"overnight too late", at(7, 1, 0), at(7, 2, 1), false},
		{"empty", at(7, 9, 0), at(7, 9, 0), false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := OpenDuring(p, tc.start, tc.end); got != tc.want {
				t.Fatalf("got %v", got)
			}
		})
	}
}

func TestOpenDuringUnsortedAdjacentIntervals(t *testing.T) {
	p := Place{OpeningHours: map[string][][2]string{"mon": {{"12:00", "17:00"}, {"09:00", "12:00"}}}}
	loc := time.FixedZone("ICT", 7*3600)
	start := time.Date(2026, 12, 7, 9, 0, 0, 0, loc)
	if !OpenDuring(p, start, start.Add(8*time.Hour)) {
		t.Fatal("adjacent intervals should cover the full stop regardless of order")
	}
}

func TestPublishedTravelMatrix(t *testing.T) {
	m, err := LoadTravelMatrix(filepath.Join("..", "..", "..", "data", "atp-data-export"))
	if err != nil {
		t.Fatal(err)
	}
	if _, _, ok := m.Lookup("p001", "p150"); !ok {
		t.Fatal("published place IDs missing")
	}
}

func TestTravelMatrix(t *testing.T) {
	dir := t.TempDir()
	write := func(s string) {
		t.Helper()
		if err := os.WriteFile(filepath.Join(dir, "travel_time_matrix.json"), []byte(s), 0600); err != nil {
			t.Fatal(err)
		}
	}
	write(`{"mode":"motorbike","unit":{"minutes":"min","distance":"m"},"place_ids":["b","a"],"minutes":[[0,3],[5,0]],"distance_m":[[0,0],[7,0]]}`)
	m, err := LoadTravelMatrix(dir)
	if err != nil {
		t.Fatal(err)
	}
	if duration, distance, ok := m.Lookup("a", "b"); !ok || duration != 5 || distance != 7 {
		t.Fatalf("reverse: %d %d %v", duration, distance, ok)
	}
	if duration, distance, ok := m.Lookup("b", "a"); !ok || duration != 3 || distance != 0 {
		t.Fatalf("forward: %d %d %v", duration, distance, ok)
	}
	if _, _, ok := m.Lookup("a", "missing"); ok {
		t.Fatal("unknown place")
	}
	for _, s := range []string{
		`null`, `{"mode":"motorbike","unit":{"minutes":"min","distance":"m"},"place_ids":["a","a"],"minutes":[[0,1],[1,0]],"distance_m":[[0,1],[1,0]]}`,
		`{"mode":"motorbike","unit":{"minutes":"min","distance":"m"},"place_ids":["a"],"minutes":[[]],"distance_m":[[0]]}`,
		`{"mode":"motorbike","unit":{"minutes":"min","distance":"m"},"place_ids":["a"],"minutes":[[null]],"distance_m":[[0]]}`,
		`{"mode":"motorbike","unit":{"minutes":"min","distance":"m"},"place_ids":["a"],"minutes":[[-1]],"distance_m":[[0]]}`,
	} {
		write(s)
		if _, err := LoadTravelMatrix(dir); err == nil {
			t.Fatalf("accepted invalid matrix %s", s)
		}
	}
}
