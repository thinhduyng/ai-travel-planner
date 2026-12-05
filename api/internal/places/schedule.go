package places

import "time"

// ScheduleStop is one ordered visit; ItemID is empty when no item was selected.
type ScheduleStop struct {
	PlaceID, ItemID string
	Start, End      time.Time
}

// ScheduleViolation identifies the failed rule and the affected stop's zero-based index.
type ScheduleViolation struct {
	StopIndex int
	Rule      string
}

// CheckSchedule checks catalog membership, opening hours and directed travel gaps.
// It does not check budget or weather and is not a complete Save validator.
func CheckSchedule(c *Catalog, m *TravelMatrix, stops []ScheduleStop) []ScheduleViolation {
	var violations []ScheduleViolation
	for i, stop := range stops {
		var place Place
		var exists bool
		if c != nil {
			place, exists = c.Place(stop.PlaceID)
		}
		if !exists {
			violations = append(violations, ScheduleViolation{i, "place"})
		} else {
			if stop.ItemID != "" {
				if _, ok := c.Item(stop.PlaceID, stop.ItemID); !ok {
					violations = append(violations, ScheduleViolation{i, "item"})
				}
			}
			if !OpenDuring(place, stop.Start, stop.End) {
				violations = append(violations, ScheduleViolation{i, "opening_hours"})
			}
		}
		if i > 0 {
			previous := stops[i-1] // #nosec G602 -- i is positive and comes from ranging over stops.
			var minutes int
			var ok bool
			if m != nil {
				minutes, _, ok = m.Lookup(previous.PlaceID, stop.PlaceID)
			}
			if !ok {
				violations = append(violations, ScheduleViolation{i, "travel_data"})
			} else if gap := stop.Start.Sub(previous.End); gap < 0 || int64(gap/time.Minute) < int64(minutes) {
				violations = append(violations, ScheduleViolation{i, "travel"})
			}
		}
	}
	return violations
}
