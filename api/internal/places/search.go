package places

import (
	"strconv"
	"strings"
)

// Filter describes optional place search criteria.
type Filter struct {
	Category, District string
	PriceLevel         int
	Weekday, Time      string
}

var weekdays = []string{"mon", "tue", "wed", "thu", "fri", "sat", "sun"}

func minutes(s string, maxHour int) (int, bool) {
	if len(s) != 5 || s[2] != ':' {
		return 0, false
	}
	for _, i := range []int{0, 1, 3, 4} {
		if s[i] < '0' || s[i] > '9' {
			return 0, false
		}
	}
	h, e1 := strconv.Atoi(s[:2])
	m, e2 := strconv.Atoi(s[3:])
	if e1 != nil || e2 != nil || h < 0 || h > maxHour || m < 0 || m > 59 {
		return 0, false
	}
	return h*60 + m, true
}
func intervalMinutes(interval [2]string) (int, int, bool) {
	start, a := minutes(interval[0], 23)
	end, b := minutes(interval[1], 47)
	return start, end, a && b && start < end
}

func openAt(p Place, day, clock string) bool {
	n, ok := minutes(clock, 23)
	if !ok {
		return false
	}
	for i, d := range weekdays {
		if day != d {
			continue
		}
		for _, prev := range []bool{false, true} {
			key := d
			at := n
			if prev {
				key = weekdays[(i+6)%7]
				at += 1440
			}
			for _, interval := range p.OpeningHours[key] {
				start, end, valid := intervalMinutes(interval)
				if valid && start <= at && at < end {
					return true
				}
			}
		}
		break
	}
	return false
}

// Search returns all places matching the filter.
func (c *Catalog) Search(f Filter) []Place {
	out := make([]Place, 0)
	for _, p := range c.places {
		if f.Category != "" && !strings.EqualFold(p.Category, f.Category) || f.District != "" && !strings.EqualFold(p.District, f.District) || f.PriceLevel != 0 && p.PriceLevel != f.PriceLevel || f.Weekday != "" && !openAt(p, f.Weekday, f.Time) {
			continue
		}
		out = append(out, p)
	}
	return out
}

// Candidates returns matching places eligible for an itinerary.
func (c *Catalog) Candidates(f Filter) []Place {
	out := make([]Place, 0)
	for _, p := range c.Search(f) {
		if c.eligible(p) {
			out = append(out, p)
		}
	}
	return out
}
