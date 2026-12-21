package places

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestScheduleMissingDependenciesAndLargeTravel(t *testing.T) {
	c, err := Load(fixture(t, `[{"id":"a","opening_hours":{"mon":[["09:00","12:00"]]}},{"id":"b","opening_hours":{"mon":[["09:00","12:00"]]}}]`, `[]`))
	if err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	data := `{"mode":"motorbike","unit":{"minutes":"min","distance":"m"},"place_ids":["a","b"],"minutes":[[0,153722868],[1,0]],"distance_m":[[0,1],[1,0]]}`
	if err := os.WriteFile(filepath.Join(dir, "travel_time_matrix.json"), []byte(data), 0600); err != nil {
		t.Fatal(err)
	}
	m, err := LoadTravelMatrix(dir)
	if err != nil {
		t.Fatal(err)
	}
	start := time.Date(2026, 12, 7, 9, 0, 0, 0, time.FixedZone("ICT", 7*3600))
	stops := []ScheduleStop{{PlaceID: "a", Start: start, End: start.Add(time.Hour)}, {PlaceID: "b", Start: start.Add(2 * time.Hour), End: start.Add(3 * time.Hour)}}
	for _, tc := range []struct {
		name    string
		catalog *Catalog
		matrix  *TravelMatrix
		want    []ScheduleViolation
	}{
		{"large loaded matrix", c, m, []ScheduleViolation{{1, "travel"}}},
		{"missing matrix", c, nil, []ScheduleViolation{{1, "travel_data"}}},
		{"missing catalog", nil, m, []ScheduleViolation{{0, "place"}, {1, "place"}, {1, "travel"}}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got := CheckSchedule(tc.catalog, tc.matrix, stops)
			if len(got) != len(tc.want) {
				t.Fatalf("got %v want %v", got, tc.want)
			}
			for i := range got {
				if got[i] != tc.want[i] {
					t.Fatalf("got %v want %v", got, tc.want)
				}
			}
		})
	}
}

func TestScheduleOvernightOpening(t *testing.T) {
	c, err := Load(fixture(t, `[{"id":"a","opening_hours":{"sun":[["22:00","26:00"]]}}]`, `[]`))
	if err != nil {
		t.Fatal(err)
	}
	start := time.Date(2026, 12, 6, 23, 0, 0, 0, time.FixedZone("ICT", 7*3600))
	for _, tc := range []struct {
		end  time.Time
		want int
	}{{start.Add(3 * time.Hour), 0}, {start.Add(3*time.Hour + time.Minute), 1}} {
		got := CheckSchedule(c, nil, []ScheduleStop{{PlaceID: "a", Start: start, End: tc.end}})
		if len(got) != tc.want || (tc.want == 1 && got[0].Rule != "opening_hours") {
			t.Fatalf("got %v", got)
		}
	}
}

func TestScheduleChecks(t *testing.T) {
	c, err := Load(fixture(t, `[{"id":"a","opening_hours":{"mon":[["09:00","12:00"]]}},{"id":"b","opening_hours":{"mon":[["09:00","12:00"]]}},{"id":"c","opening_hours":{"mon":[["09:00","12:00"]]}}]`, `[{"item_id":"x","place_id":"a","price_vnd":0}]`))
	if err != nil {
		t.Fatal(err)
	}
	zero, five, three := 0, 5, 3
	m := &TravelMatrix{index: map[string]int{"a": 0, "b": 1}, minutes: [][]*int{{&zero, &five}, {&three, &zero}}, distance: [][]*int{{&zero, &zero}, {&zero, &zero}}}
	at := func(h, minute int) time.Time {
		return time.Date(2026, 12, 7, h, minute, 0, 0, time.FixedZone("ICT", 7*3600))
	}
	a := ScheduleStop{PlaceID: "a", ItemID: "x", Start: at(9, 0), End: at(10, 0)}
	b := ScheduleStop{PlaceID: "b", Start: at(10, 5), End: at(11, 0)}
	for _, tc := range []struct {
		name  string
		stops []ScheduleStop
		want  []ScheduleViolation
	}{
		{"exact travel", []ScheduleStop{a, b}, nil},
		{"unknown place", []ScheduleStop{{PlaceID: "missing", Start: at(9, 0), End: at(10, 0)}}, []ScheduleViolation{{0, "place"}}},
		{"unknown item", []ScheduleStop{{PlaceID: "a", ItemID: "missing", Start: at(9, 0), End: at(10, 0)}}, []ScheduleViolation{{0, "item"}}},
		{"wrong place item", []ScheduleStop{{PlaceID: "b", ItemID: "x", Start: at(9, 0), End: at(10, 0)}}, []ScheduleViolation{{0, "item"}}},
		{"closed part of interval", []ScheduleStop{{PlaceID: "a", Start: at(11, 0), End: at(12, 1)}}, []ScheduleViolation{{0, "opening_hours"}}},
		{"short travel", []ScheduleStop{a, {PlaceID: "b", Start: at(10, 4), End: at(11, 0)}}, []ScheduleViolation{{1, "travel"}}},
		{"overlap", []ScheduleStop{a, {PlaceID: "b", Start: at(9, 59), End: at(11, 0)}}, []ScheduleViolation{{1, "travel"}}},
		{"unknown matrix", []ScheduleStop{a, {PlaceID: "c", Start: at(10, 30), End: at(11, 0)}}, []ScheduleViolation{{1, "travel_data"}}},
		{"directed reverse", []ScheduleStop{{PlaceID: "b", Start: at(9, 0), End: at(10, 0)}, {PlaceID: "a", Start: at(10, 3), End: at(11, 0)}}, nil},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got := CheckSchedule(c, m, tc.stops)
			if len(got) != len(tc.want) {
				t.Fatalf("got %v want %v", got, tc.want)
			}
			for i := range got {
				if got[i] != tc.want[i] {
					t.Fatalf("got %v want %v", got, tc.want)
				}
			}
		})
	}
}
