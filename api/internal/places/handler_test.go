package places

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestHTTP(t *testing.T) {
	c, err := Load(fixture(t, `[{"id":"x","category":"museum","district":"D","price_level":2,"ticket_price_vnd":0,"opening_hours":{"mon":[["09:00","17:00"]]}}]`, `[{"item_id":"m","place_id":"x","price_vnd":0}]`))
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	Register(mux, c)
	for _, tc := range []struct {
		url    string
		status int
	}{{"/v1/places?category=museum&district=D&price_level=2&weekday=mon&time=09:00", 200}, {"/v1/places/x", 200}, {"/v1/places/nope", 404}, {"/v1/places?weekday=mon", 400}, {"/v1/places?time=09:00", 400}, {"/v1/places?weekday=abc&time=09:00", 400}, {"/v1/places?weekday=mon&time=24:00", 400}, {"/v1/places?price_level=5", 400}} {
		t.Run(tc.url, func(t *testing.T) {
			r := httptest.NewRecorder()
			mux.ServeHTTP(r, httptest.NewRequest("GET", tc.url, nil))
			if r.Code != tc.status {
				t.Fatalf("status %d body %s", r.Code, r.Body.String())
			}
			var body map[string]any
			if err := json.Unmarshal(r.Body.Bytes(), &body); err != nil {
				t.Fatal(err)
			}
			if tc.status >= 400 {
				e, ok := body["error"].(map[string]any)
				if !ok || e["details"] == nil {
					t.Fatalf("error shape: %v", body)
				}
			}
			if tc.url == "/v1/places/x" && len(body["menu"].([]any)) != 1 {
				t.Fatal(body)
			}
		})
	}
}
func TestUnsupportedMethods(t *testing.T) {
	mux := http.NewServeMux()
	Register(mux, nil)
	for _, path := range []string{"/v1/places", "/v1/places/x"} {
		for _, method := range []string{"POST", "PUT", "DELETE"} {
			t.Run(method+path, func(t *testing.T) {
				r := httptest.NewRecorder()
				mux.ServeHTTP(r, httptest.NewRequest(method, path, nil))
				if r.Code != http.StatusMethodNotAllowed || r.Header().Get("Allow") != "GET, HEAD" {
					t.Fatalf("status=%d allow=%q", r.Code, r.Header().Get("Allow"))
				}
				var body struct {
					Error struct {
						Code    string `json:"code"`
						Message string `json:"message"`
						Details []any  `json:"details"`
					} `json:"error"`
				}
				if err := json.Unmarshal(r.Body.Bytes(), &body); err != nil || body.Error.Code == "" || body.Error.Message == "" || body.Error.Details == nil {
					t.Fatalf("invalid error %s: %v", r.Body.String(), err)
				}
			})
		}
	}
}

func TestSearchHTTPFilters(t *testing.T) {
	c, err := Load(fixture(t, `[{"id":"x","category":"museum","district":"D","price_level":2,"opening_hours":{"mon":[["09:00","17:00"]]}},{"id":"y","category":"cafe","district":"D","price_level":2,"opening_hours":{"mon":[["09:00","17:00"]]}},{"id":"z","category":"museum","district":"E","price_level":2,"opening_hours":{"mon":[["09:00","17:00"]]}}]`, `[]`))
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	Register(mux, c)
	for _, tc := range []struct{ query, id string }{{"category=museum&district=D&price_level=2&weekday=mon&time=09:00", "x"}, {"category=museum&district=D&weekday=mon&time=17:00", ""}, {"category=missing", ""}} {
		r := httptest.NewRecorder()
		mux.ServeHTTP(r, httptest.NewRequest("GET", "/v1/places?"+tc.query, nil))
		var body struct {
			Places []Place `json:"places"`
		}
		if err := json.Unmarshal(r.Body.Bytes(), &body); err != nil || r.Code != 200 {
			t.Fatalf("status %d: %v", r.Code, err)
		}
		if tc.id == "" {
			if len(body.Places) != 0 {
				t.Fatalf("unexpected matches: %+v", body.Places)
			}
		} else if len(body.Places) != 1 || body.Places[0].ID != tc.id {
			t.Fatalf("matches: %+v", body.Places)
		}
	}
}

func TestSignedTimeRejected(t *testing.T) {
	c, err := Load(fixture(t, `[]`, `[]`))
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	Register(mux, c)
	r := httptest.NewRecorder()
	mux.ServeHTTP(r, httptest.NewRequest("GET", "/v1/places?weekday=mon&time=%2B1:00", nil))
	if r.Code != 400 {
		t.Fatalf("got %d", r.Code)
	}
}
func TestNoCatalog(t *testing.T) {
	mux := http.NewServeMux()
	Register(mux, nil)
	r := httptest.NewRecorder()
	mux.ServeHTTP(r, httptest.NewRequest("GET", "/v1/places", nil))
	if r.Code != 503 {
		t.Fatal(r.Code)
	}
}
