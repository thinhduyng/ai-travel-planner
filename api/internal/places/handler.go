package places

import (
	"encoding/json"
	"net/http"
	"strconv"
)

func respond(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}
func fail(w http.ResponseWriter, status int, code, message string) {
	respond(w, status, map[string]any{"error": map[string]any{"code": code, "message": message, "details": []any{}}})
}

// Register adds the place endpoints to mux.
func Register(mux *http.ServeMux, c *Catalog) {
	methodNotAllowed := func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Allow", "GET, HEAD")
		fail(w, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed")
	}
	mux.HandleFunc("/v1/places", methodNotAllowed)
	mux.HandleFunc("/v1/places/{id}", methodNotAllowed)
	mux.HandleFunc("GET /v1/places", func(w http.ResponseWriter, r *http.Request) {
		if c == nil {
			fail(w, 503, "SERVICE_UNAVAILABLE", "Place catalog unavailable")
			return
		}
		q := r.URL.Query()
		f := Filter{Category: q.Get("category"), District: q.Get("district"), Weekday: q.Get("weekday"), Time: q.Get("time")}
		invalid := false
		if _, exists := q["price_level"]; exists {
			p, err := strconv.Atoi(q.Get("price_level"))
			if err != nil || p < 1 || p > 4 {
				invalid = true
			}
			f.PriceLevel = p
		}
		_, hasDay := q["weekday"]
		_, hasTime := q["time"]
		if hasDay != hasTime {
			invalid = true
		}
		if hasDay {
			validDay := false
			for _, d := range weekdays {
				if f.Weekday == d {
					validDay = true
				}
			}
			_, validTime := minutes(f.Time, 23)
			if !validDay || !validTime {
				invalid = true
			}
		}
		if invalid {
			fail(w, 400, "VALIDATION_ERROR", "Query parameters are invalid")
			return
		}
		respond(w, 200, map[string]any{"places": c.Search(f)})
	})
	mux.HandleFunc("GET /v1/places/{id}", func(w http.ResponseWriter, r *http.Request) {
		if c == nil {
			fail(w, 503, "SERVICE_UNAVAILABLE", "Place catalog unavailable")
			return
		}
		id := r.PathValue("id")
		for _, p := range c.places {
			if p.ID == id {
				menu := c.menu[id]
				if menu == nil {
					menu = []MenuItem{}
				}
				respond(w, 200, map[string]any{"place": p, "menu": menu})
				return
			}
		}
		fail(w, 404, "NOT_FOUND", "Place not found")
	})
}
