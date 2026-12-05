package agenthttp

import (
	"errors"
	"time"
)

// ErrInvalidTrip indicates trip constraints are missing or inconsistent.
var ErrInvalidTrip = errors.New("invalid trip request")

func validateTrip(trip TripRequest, catalog Catalog) error {
	if len(trip.Dates) == 0 || len(trip.Dates) > 7 || trip.StartPlaceID == "" {
		return ErrInvalidTrip
	}
	start, err := time.Parse("15:04", trip.DailyStart)
	if err != nil {
		return ErrInvalidTrip
	}
	end, err := time.Parse("15:04", trip.DailyEnd)
	if err != nil || !end.After(start) {
		return ErrInvalidTrip
	}
	var previous time.Time
	for i, value := range trip.Dates {
		date, err := time.Parse("2006-01-02", value)
		if err != nil || date.Format("2006-01-02") != value {
			return ErrInvalidTrip
		}
		if i > 0 && !date.Equal(previous.AddDate(0, 0, 1)) {
			return ErrInvalidTrip
		}
		previous = date
	}
	if _, ok := catalog.Place(trip.StartPlaceID); !ok {
		return ErrInvalidTrip
	}
	return nil
}

func scheduleWithinTrip(stops []Stop, trip TripRequest) bool {
	dates := make(map[string]bool, len(trip.Dates))
	for _, date := range trip.Dates {
		dates[date] = true
	}
	dailyStart, err := time.Parse("15:04", trip.DailyStart)
	if err != nil {
		return false
	}
	dailyEnd, err := time.Parse("15:04", trip.DailyEnd)
	if err != nil {
		return false
	}
	location := time.FixedZone("ICT", 7*60*60)
	for _, stop := range stops {
		start := stop.Start.In(location)
		end := stop.End.In(location)
		date := start.Format("2006-01-02")
		if !dates[date] || end.Format("2006-01-02") != date {
			return false
		}
		startBound := time.Date(start.Year(), start.Month(), start.Day(), dailyStart.Hour(), dailyStart.Minute(), 0, 0, location)
		endBound := time.Date(end.Year(), end.Month(), end.Day(), dailyEnd.Hour(), dailyEnd.Minute(), 0, 0, location)
		if start.Before(startBound) || end.After(endBound) || !end.After(start) {
			return false
		}
	}
	return true
}
