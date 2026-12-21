package weather

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"math"
	"net/http"
	"net/url"
	"strconv"
	"time"
)

// Fetch requests only public catalog coordinates from Open-Meteo, never user data.
// The caller owns client timeouts; the response is bounded and errors are generic.
func Fetch(ctx context.Context, client *http.Client, lat, lon float64, now time.Time) (Forecast, error) {
	invalid := errors.New("forecast unavailable")
	if client == nil || math.IsNaN(lat) || math.IsNaN(lon) || math.IsInf(lat, 0) || math.IsInf(lon, 0) || lat < -90 || lat > 90 || lon < -180 || lon > 180 {
		return Forecast{}, invalid
	}
	q := url.Values{"latitude": {strconv.FormatFloat(lat, 'f', 6, 64)}, "longitude": {strconv.FormatFloat(lon, 'f', 6, 64)}, "hourly": {"precipitation_probability"}, "timezone": {"UTC"}, "forecast_days": {"8"}}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://api.open-meteo.com/v1/forecast?"+q.Encode(), nil)
	if err != nil {
		return Forecast{}, invalid
	}
	response, err := client.Do(req)
	if err != nil {
		return Forecast{}, invalid
	}
	defer func() { _ = response.Body.Close() }()
	if response.StatusCode != http.StatusOK {
		return Forecast{}, invalid
	}
	var data struct {
		Hourly struct {
			Time []string   `json:"time"`
			Rain []*float64 `json:"precipitation_probability"`
		} `json:"hourly"`
	}
	decoder := json.NewDecoder(io.LimitReader(response.Body, 1<<20))
	if err = decoder.Decode(&data); err != nil || len(data.Hourly.Time) != len(data.Hourly.Rain) || len(data.Hourly.Time) == 0 {
		return Forecast{}, invalid
	}
	result := Forecast{AsOf: now.UTC().Truncate(time.Hour)}
	for i, text := range data.Hourly.Time {
		at, err := time.Parse("2006-01-02T15:04", text)
		if err != nil || data.Hourly.Rain[i] == nil {
			return Forecast{}, invalid
		}
		if !at.Before(result.AsOf) && at.Before(result.AsOf.Add(7*24*time.Hour)) {
			result.Hours = append(result.Hours, Hour{Start: at, RainPercent: *data.Hourly.Rain[i]})
		}
	}
	return result, nil
}
