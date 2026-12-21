// Package weather checks stops against a trusted, caller-supplied hourly forecast.
package weather

import (
	"math"
	"time"
)

// Stop is a visit over the half-open interval [Start, End).
type Stop struct {
	Outdoor    bool
	Start, End time.Time
}

// Hour covers [Start, Start + 1 hour); RainPercent is between 0 and 100.
type Hour struct {
	Start       time.Time
	RainPercent float64
}

// Forecast covers [AsOf, AsOf + 7 days), with hours aligned to AsOf.
// The caller is responsible for obtaining a trusted, current forecast.
type Forecast struct {
	AsOf  time.Time
	Hours []Hour
}

// Check returns "stop" for an invalid interval, "forecast" for invalid or
// missing required data, "rain" for a violation, and "" otherwise. Only the
// part of an outdoor stop inside the forecast window is checked.
func Check(stop Stop, forecast Forecast) string {
	if stop.Start.IsZero() || stop.End.IsZero() || !stop.Start.Before(stop.End) {
		return "stop"
	}
	if !stop.Outdoor {
		return ""
	}
	if forecast.AsOf.IsZero() {
		return "forecast"
	}
	end := forecast.AsOf.Add(7 * 24 * time.Hour)
	hours := make(map[time.Time]float64, len(forecast.Hours))
	for _, hour := range forecast.Hours {
		start := hour.Start.UTC()
		offset := start.Sub(forecast.AsOf)
		if start.IsZero() || start.Before(forecast.AsOf) || !start.Before(end) || offset%time.Hour != 0 || math.IsNaN(hour.RainPercent) || hour.RainPercent < 0 || hour.RainPercent > 100 {
			return "forecast"
		}
		if _, exists := hours[start]; exists {
			return "forecast"
		}
		hours[start] = hour.RainPercent
	}
	start := stop.Start
	if start.Before(forecast.AsOf) {
		start = forecast.AsOf
	}
	until := stop.End
	if until.After(end) {
		until = end
	}
	if !start.Before(until) {
		return ""
	}
	first := forecast.AsOf.Add((start.Sub(forecast.AsOf) / time.Hour) * time.Hour)
	rain := false
	for at := first; at.Before(until); at = at.Add(time.Hour) {
		percent, ok := hours[at.UTC()]
		if !ok {
			return "forecast"
		}
		if percent > 60 {
			rain = true
		}
	}
	if rain {
		return "rain"
	}
	return ""
}
