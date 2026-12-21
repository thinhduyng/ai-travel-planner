package weather

import (
	"math"
	"testing"
	"time"
)

func TestCheck(t *testing.T) {
	now := time.Date(2026, 12, 5, 10, 0, 0, 0, time.UTC)
	stop := Stop{Outdoor: true, Start: now, End: now.Add(time.Hour)}
	forecast := Forecast{AsOf: now, Hours: []Hour{{Start: now, RainPercent: 60}}}
	tests := []struct {
		name     string
		stop     Stop
		forecast Forecast
		want     string
	}{
		{"threshold", stop, forecast, ""},
		{"above threshold", stop, Forecast{now, []Hour{{now, 60.1}}}, "rain"},
		{"indoor without forecast", Stop{false, now, now.Add(time.Hour)}, Forecast{}, ""},
		{"missing", stop, Forecast{AsOf: now}, "forecast"},
		{"partial coverage", Stop{true, now, now.Add(2 * time.Hour)}, forecast, "forecast"},
		{"later hour rainy", Stop{true, now, now.Add(2 * time.Hour)}, Forecast{now, []Hour{{now, 0}, {now.Add(time.Hour), 61}}}, "rain"},
		{"rain with missing coverage", Stop{true, now, now.Add(2 * time.Hour)}, Forecast{now, []Hour{{now, 61}}}, "forecast"},
		{"end exclusive", Stop{true, now, now.Add(time.Hour)}, Forecast{now, []Hour{{now, 0}, {now.Add(time.Hour), 100}}}, ""},
		{"before forecast", Stop{true, now.Add(-time.Hour), now}, Forecast{AsOf: now}, ""},
		{"at horizon", Stop{true, now.Add(7 * 24 * time.Hour), now.Add(7*24*time.Hour + time.Hour)}, Forecast{AsOf: now}, ""},
		{"cross horizon", Stop{true, now.Add(7*24*time.Hour - time.Minute), now.Add(7*24*time.Hour + time.Minute)}, Forecast{now, []Hour{{now.Add(7*24*time.Hour - time.Hour), 61}}}, "rain"},
		{"invalid stop", Stop{true, now, now}, forecast, "stop"},
		{"missing as of", stop, Forecast{}, "forecast"},
		{"nan", stop, Forecast{now, []Hour{{now, math.NaN()}}}, "forecast"},
		{"negative", stop, Forecast{now, []Hour{{now, -1}}}, "forecast"},
		{"above 100", stop, Forecast{now, []Hour{{now, 101}}}, "forecast"},
		{"duplicate", stop, Forecast{now, []Hour{{now, 0}, {now, 100}}}, "forecast"},
		{"misaligned", stop, Forecast{now, []Hour{{now.Add(time.Minute), 0}}}, "forecast"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := Check(tt.stop, tt.forecast); got != tt.want {
				t.Errorf("Check() = %q, want %q", got, tt.want)
			}
		})
	}
}
