package places

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"time"
)

// Place returns a place from the loaded catalog, regardless of search eligibility.
func (c *Catalog) Place(id string) (Place, bool) {
	for _, p := range c.places {
		if p.ID == id {
			return p, true
		}
	}
	return Place{}, false
}

// Item returns an item only when it belongs to the requested place.
func (c *Catalog) Item(placeID, itemID string) (MenuItem, bool) {
	if itemID == "" {
		return MenuItem{}, false
	}
	for _, item := range c.menu[placeID] {
		if item.ItemID == itemID {
			return item, true
		}
	}
	return MenuItem{}, false
}

// OpenDuring checks the entire nonempty interval against Vietnam local opening hours.
func OpenDuring(p Place, start, end time.Time) bool {
	if !end.After(start) {
		return false
	}
	loc := time.FixedZone("ICT", 7*60*60)
	start, end = start.In(loc), end.In(loc)
	day := time.Date(start.Year(), start.Month(), start.Day(), 0, 0, 0, 0, loc).AddDate(0, 0, -1)
	covered := start
	for !day.After(end) {
		key := weekdays[(int(day.Weekday())+6)%7]
		intervals := append([][2]string(nil), p.OpeningHours[key]...)
		sort.Slice(intervals, func(i, j int) bool { return intervals[i][0] < intervals[j][0] })
		for _, interval := range intervals {
			a, b, ok := intervalMinutes(interval)
			if !ok {
				continue
			}
			opening, closing := day.Add(time.Duration(a)*time.Minute), day.Add(time.Duration(b)*time.Minute)
			if !opening.After(covered) && closing.After(covered) {
				covered = closing
			}
			if !covered.Before(end) {
				return true
			}
		}
		day = day.AddDate(0, 0, 1)
	}
	return false
}

// TravelMatrix stores directed motorbike journey measurements.
type TravelMatrix struct {
	index             map[string]int
	minutes, distance [][]*int
}

// LoadTravelMatrix loads and validates the exported directed matrix.
func LoadTravelMatrix(dir string) (*TravelMatrix, error) {
	b, err := os.ReadFile(filepath.Join(dir, "travel_time_matrix.json")) // #nosec G304 -- directory is selected by the caller; filename is fixed.
	if err != nil {
		return nil, err
	}
	var data struct {
		Mode string `json:"mode"`
		Unit struct {
			Minutes  string `json:"minutes"`
			Distance string `json:"distance"`
		} `json:"unit"`
		IDs      []string `json:"place_ids"`
		Minutes  [][]*int `json:"minutes"`
		Distance [][]*int `json:"distance_m"`
	}
	if err := json.Unmarshal(b, &data); err != nil {
		return nil, fmt.Errorf("travel matrix: %w", err)
	}
	n := len(data.IDs)
	if data.Mode != "motorbike" || data.Unit.Minutes != "min" || data.Unit.Distance != "m" || n == 0 || len(data.Minutes) != n || len(data.Distance) != n {
		return nil, fmt.Errorf("invalid travel matrix")
	}
	m := &TravelMatrix{index: make(map[string]int, n), minutes: data.Minutes, distance: data.Distance}
	for i, id := range data.IDs {
		if id == "" {
			return nil, fmt.Errorf("empty matrix place id")
		}
		if _, exists := m.index[id]; exists {
			return nil, fmt.Errorf("duplicate matrix place id")
		}
		m.index[id] = i
		if len(data.Minutes[i]) != n || len(data.Distance[i]) != n {
			return nil, fmt.Errorf("invalid matrix dimensions")
		}
		for j := range data.IDs {
			a, b := data.Minutes[i][j], data.Distance[i][j]
			if a == nil || b == nil || *a < 0 || *b < 0 || (i == j && (*a != 0 || *b != 0)) {
				return nil, fmt.Errorf("invalid matrix measurement")
			}
		}
	}
	return m, nil
}

// Lookup returns the directed journey time and distance, or false for unknown IDs.
func (m *TravelMatrix) Lookup(from, to string) (int, int, bool) {
	i, ok := m.index[from]
	if !ok {
		return 0, 0, false
	}
	j, ok := m.index[to]
	if !ok {
		return 0, 0, false
	}
	return *m.minutes[i][j], *m.distance[i][j], true
}
