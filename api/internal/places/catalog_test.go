package places

import (
	"os"
	"path/filepath"
	"testing"
)

func fixture(t *testing.T, places, menu string) string {
	t.Helper()
	dir := t.TempDir()
	for name, content := range map[string]string{"places.json": places, "menu_items.json": menu} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(content), 0600); err != nil {
			t.Fatal(err)
		}
	}
	return dir
}

func TestLoadAndEligibility(t *testing.T) {
	dir := fixture(t, `[{"id":"free","ticket_price_vnd":0,"opening_hours":{"mon":[["09:00","17:00"]]}},{"id":"missing","opening_hours":{"mon":[["09:00","17:00"]]}},{"id":"hours","ticket_price_vnd":0},{"id":"menu","ticket_price_vnd":0,"opening_hours":{"mon":[["09:00","17:00"]]}}]`, `[{"item_id":"a","place_id":"free","price_vnd":0},{"item_id":"b","place_id":"missing","price_vnd":0},{"item_id":"c","place_id":"hours","price_vnd":0}]`)
	c, err := Load(dir)
	if err != nil {
		t.Fatal(err)
	}
	if got := c.Candidates(Filter{}); len(got) != 1 || got[0].ID != "free" {
		t.Fatalf("candidates: %+v", got)
	}
}

func TestMenuPriceRequired(t *testing.T) {
	for _, tc := range []struct {
		name, item string
		valid      bool
	}{
		{"missing", `{"place_id":"x"}`, false}, {"null", `{"place_id":"x","price_vnd":null}`, false},
		{"zero", `{"place_id":"x","price_vnd":0}`, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			_, err := Load(fixture(t, `[{"id":"x"}]`, `[`+tc.item+`]`))
			if (err == nil) != tc.valid {
				t.Fatalf("error: %v", err)
			}
		})
	}
}

func TestCandidateRequiresValidKnownDayInterval(t *testing.T) {
	c, err := Load(fixture(t, `[{"id":"unknown","ticket_price_vnd":0,"opening_hours":{"holiday":[["09:00","10:00"]]}},{"id":"bad","ticket_price_vnd":0,"opening_hours":{"mon":[["nonsense","10:00"],["11:00","10:00"]]}},{"id":"valid","ticket_price_vnd":0,"opening_hours":{"sun":[["23:00","26:00"]]}}]`, `[{"place_id":"unknown","price_vnd":0},{"place_id":"bad","price_vnd":0},{"place_id":"valid","price_vnd":0}]`))
	if err != nil {
		t.Fatal(err)
	}
	got := c.Candidates(Filter{})
	if len(got) != 1 || got[0].ID != "valid" {
		t.Fatalf("candidates: %+v", got)
	}
}

func TestLoadErrors(t *testing.T) {
	for _, tc := range []struct{ name, places, menu string }{{"malformed", `[`, `[]`}, {"unknown reference", `[{"id":"x"}]`, `[{"place_id":"other","price_vnd":0}]`}, {"null", `null`, `[]`}} {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := Load(fixture(t, tc.places, tc.menu)); err == nil {
				t.Fatal("expected error")
			}
		})
	}
	if _, err := Load(t.TempDir()); err == nil {
		t.Fatal("expected missing file error")
	}
}

func TestLoadPopulatesPhotos(t *testing.T) {
	c, err := Load(fixture(t, `[{"id":"p001","category":"museum"},{"id":"custom","category":"cafe","photos":["https://example.test/a.jpg"]}]`, `[]`))
	if err != nil {
		t.Fatal(err)
	}
	p1, ok := c.Place("p001")
	if !ok || len(p1.Photos) == 0 {
		t.Fatalf("expected default photos for p001, got %+v", p1.Photos)
	}
	p2, ok := c.Place("custom")
	if !ok || len(p2.Photos) != 1 || p2.Photos[0] != "https://example.test/a.jpg" {
		t.Fatalf("expected explicit photo preserved, got %+v", p2.Photos)
	}
}
