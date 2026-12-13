package weather

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestLoadFileUsesVietnamHoursAndRainThreshold(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "weather.json")
	if err := os.WriteFile(path, []byte(`{"days":{"2026-12-14":{"holiday":null,"rain":[10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,61,10,10,10,10,10,10,10]}}}`), 0o600); err != nil {
		t.Fatal(err)
	}
	forecast, err := LoadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	loc := time.FixedZone("ICT", 7*60*60)
	start := time.Date(2026, 12, 14, 16, 0, 0, 0, loc)
	if got := Check(Stop{Outdoor: true, Start: start, End: start.Add(time.Hour)}, forecast); got != "rain" {
		t.Fatalf("16:00 hour = %q, want rain", got)
	}
	if got := Check(Stop{Outdoor: true, Start: start.Add(-time.Hour), End: start}, forecast); got != "" {
		t.Fatalf("end-exclusive 16:00 = %q", got)
	}
}

func TestLoadPublishedDevWeather(t *testing.T) {
	forecast, err := LoadFile(filepath.Join("..", "..", "..", "data", "atp-data-export", "weather.json"))
	if err != nil {
		t.Fatal(err)
	}
	if len(forecast.Hours) != 9*24 {
		t.Fatalf("hours = %d", len(forecast.Hours))
	}
}
