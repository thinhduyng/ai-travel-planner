package weather

import (
	"context"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"
)

type roundTrip func(*http.Request) (*http.Response, error)

func (f roundTrip) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func TestOpenMeteoTrustedForecast(t *testing.T) {
	now := time.Date(2026, 12, 7, 9, 15, 0, 0, time.UTC)
	client := &http.Client{Transport: roundTrip(func(r *http.Request) (*http.Response, error) {
		if r.URL.Host != "api.open-meteo.com" || r.URL.Query().Get("hourly") != "precipitation_probability" {
			t.Fatal("wrong forecast request")
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(`{"hourly":{"time":["2026-12-07T09:00","2026-12-07T10:00"],"precipitation_probability":[60,61]}}`)), Header: make(http.Header)}, nil
	})}
	forecast, err := Fetch(context.Background(), client, 10.7, 106.6, now)
	if err != nil || len(forecast.Hours) != 2 || forecast.AsOf != now.Truncate(time.Hour) {
		t.Fatalf("%+v %v", forecast, err)
	}
	if Check(Stop{Outdoor: true, Start: now, End: now.Add(time.Hour)}, forecast) != "rain" {
		t.Fatal("rain not rejected")
	}
}
