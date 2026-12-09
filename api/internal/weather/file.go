package weather

import (
	"encoding/json"
	"errors"
	"os"
	"sort"
	"time"
)

// LoadFile reads a published eval weather.json (hourly rain by local Vietnam date).
func LoadFile(path string) (Forecast, error) {
	data, err := os.ReadFile(path) // #nosec G304 -- path is chosen by the operator or tests
	if err != nil {
		return Forecast{}, errors.New("forecast unavailable")
	}
	var raw struct {
		Days map[string]struct {
			Rain []*float64 `json:"rain"`
		} `json:"days"`
	}
	if err := json.Unmarshal(data, &raw); err != nil || len(raw.Days) == 0 {
		return Forecast{}, errors.New("forecast unavailable")
	}
	loc := time.FixedZone("ICT", 7*60*60)
	hours := make([]Hour, 0, len(raw.Days)*24)
	for date, day := range raw.Days {
		dayStart, err := time.ParseInLocation("2006-01-02", date, loc)
		if err != nil || len(day.Rain) != 24 {
			return Forecast{}, errors.New("forecast unavailable")
		}
		for h, rain := range day.Rain {
			if rain == nil || *rain < 0 || *rain > 100 {
				return Forecast{}, errors.New("forecast unavailable")
			}
			hours = append(hours, Hour{Start: dayStart.Add(time.Duration(h) * time.Hour).UTC(), RainPercent: *rain})
		}
	}
	sort.Slice(hours, func(i, j int) bool { return hours[i].Start.Before(hours[j].Start) })
	return Forecast{AsOf: hours[0].Start, Hours: hours}, nil
}
