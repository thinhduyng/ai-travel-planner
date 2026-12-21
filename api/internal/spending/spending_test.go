package spending

import (
	"math"
	"os"
	"path/filepath"
	"testing"

	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
)

func catalog(t *testing.T) *places.Catalog {
	t.Helper()
	dir := t.TempDir()
	for name, data := range map[string]string{
		"places.json":     `[{"id":"p1","ticket_price_vnd":60},{"id":"p2"}]`,
		"menu_items.json": `[{"item_id":"ticket","place_id":"p1","price_vnd":60},{"item_id":"free","place_id":"p1","price_vnd":0},{"item_id":"other","place_id":"p2","price_vnd":20}]`,
	} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(data), 0600); err != nil {
			t.Fatal(err)
		}
	}
	c, err := places.Load(dir)
	if err != nil {
		t.Fatal(err)
	}
	return c
}

func TestCalculateTrustedSelectionsAndCaps(t *testing.T) {
	c := catalog(t)
	a, b, group := int64(150), int64(200), int64(300)
	got, err := Calculate(c, &group, map[string]*int64{"a": &a, "b": &b, "c": nil}, []Selection{{"a", "p1", "ticket", 2}, {"b", "p2", "other", 2}, {"c", "p1", "free", 1}})
	if err != nil {
		t.Fatal(err)
	}
	if got.TotalVND != 160 || got.MemberVND["a"] != 120 || got.MemberVND["b"] != 40 || got.EffectiveCapVND == nil || *got.EffectiveCapVND != 150 || !got.GroupExceeded || got.MemberExceeded["a"] {
		t.Fatalf("unexpected result: %+v", got)
	}
}

func TestUnsetAndZeroCaps(t *testing.T) {
	c := catalog(t)
	zero := int64(0)
	got, err := Calculate(c, nil, map[string]*int64{"a": nil}, []Selection{{"a", "p1", "ticket", 1}})
	if err != nil || got.EffectiveCapVND != nil || got.GroupExceeded || got.MemberExceeded["a"] {
		t.Fatalf("unset: %+v, %v", got, err)
	}
	got, err = Calculate(c, nil, map[string]*int64{"a": &zero}, []Selection{{"a", "p1", "ticket", 1}})
	if err != nil || got.EffectiveCapVND == nil || *got.EffectiveCapVND != 0 || !got.GroupExceeded || !got.MemberExceeded["a"] {
		t.Fatalf("zero: %+v, %v", got, err)
	}
}

func TestInvalidInputs(t *testing.T) {
	c := catalog(t)
	negative := int64(-1)
	for _, tc := range []struct {
		name      string
		group     *int64
		members   map[string]*int64
		selection Selection
	}{
		{"negative group", &negative, map[string]*int64{"a": nil}, Selection{"a", "p1", "ticket", 1}},
		{"negative member", nil, map[string]*int64{"a": &negative}, Selection{"a", "p1", "ticket", 1}},
		{"unknown member", nil, map[string]*int64{"a": nil}, Selection{"b", "p1", "ticket", 1}},
		{"empty member", nil, map[string]*int64{"": nil}, Selection{"", "p1", "ticket", 1}},
		{"missing item", nil, map[string]*int64{"a": nil}, Selection{"a", "p1", "", 1}},
		{"unknown item", nil, map[string]*int64{"a": nil}, Selection{"a", "p1", "bad", 1}},
		{"wrong place", nil, map[string]*int64{"a": nil}, Selection{"a", "p2", "ticket", 1}},
		{"unknown place", nil, map[string]*int64{"a": nil}, Selection{"a", "bad", "ticket", 1}},
		{"zero quantity", nil, map[string]*int64{"a": nil}, Selection{"a", "p1", "ticket", 0}},
		{"negative quantity", nil, map[string]*int64{"a": nil}, Selection{"a", "p1", "ticket", -1}},
		{"multiply overflow", nil, map[string]*int64{"a": nil}, Selection{"a", "p1", "ticket", math.MaxInt64}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := Calculate(c, tc.group, tc.members, []Selection{tc.selection}); err == nil {
				t.Fatal("expected error")
			}
		})
	}
}

func TestTotalOverflow(t *testing.T) {
	c := catalog(t)
	_, err := Calculate(c, nil, map[string]*int64{"a": nil, "b": nil}, []Selection{{"a", "p1", "ticket", math.MaxInt64 / 60}, {"b", "p2", "other", 2}})
	if err == nil {
		t.Fatal("expected overflow")
	}
}
