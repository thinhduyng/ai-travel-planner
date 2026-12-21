//nolint:revive // PA5 catalog endpoint declarations are documented by the route contract.
package holidays

import (
	"encoding/json"
	"net/http"
	"strconv"
	"time"
)

type Holiday struct {
	Date string `json:"date"`
	Name string `json:"name"`
}

type Handler struct{}

func NewHandler() *Handler { return &Handler{} }

func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method_not_allowed", "Method not allowed")
		return
	}
	year, err := strconv.Atoi(r.URL.Query().Get("year"))
	if err != nil || year < 2000 || year > 2100 {
		writeError(w, http.StatusBadRequest, "invalid_request", "Invalid year")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"holidays": list(year)})
}

// ForDates returns trusted fixed-date holidays matching the supplied ISO dates.
func ForDates(dates []string) []Holiday {
	out := make([]Holiday, 0)
	for _, date := range dates {
		t, err := time.Parse("2006-01-02", date)
		if err != nil {
			continue
		}
		for _, holiday := range list(t.Year()) {
			if holiday.Date == date {
				out = append(out, holiday)
				break
			}
		}
	}
	return out
}

func list(year int) []Holiday {
	fixed := []struct {
		month time.Month
		day   int
		name  string
	}{
		{time.January, 1, "New Year's Day"},
		{time.April, 30, "Reunification Day"},
		{time.May, 1, "International Workers' Day"},
		{time.September, 2, "National Day"},
	}
	out := make([]Holiday, 0, len(fixed))
	for _, holiday := range fixed {
		out = append(out, Holiday{
			Date: time.Date(year, holiday.month, holiday.day, 0, 0, 0, 0, time.UTC).Format("2006-01-02"),
			Name: holiday.name,
		})
	}
	return out
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]any{"error": map[string]any{"code": code, "message": message, "details": []any{}}})
}
