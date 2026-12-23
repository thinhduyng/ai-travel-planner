// Package places loads and searches the shared place catalog.
package places

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
)

// Source records the origin of place information.
type Source struct {
	URL    string   `json:"url"`
	Covers []string `json:"covers"`
}

// Place describes a catalog location.
type Place struct {
	ID                 string                 `json:"id"`
	Name               string                 `json:"name"`
	NameEN             *string                `json:"name_en"`
	Category           string                 `json:"category"`
	CategoryVI         string                 `json:"category_vi"`
	District           string                 `json:"district"`
	Address            string                 `json:"address"`
	Lat                float64                `json:"lat"`
	Lon                float64                `json:"lon"`
	CoordPrecision     string                 `json:"coord_precision"`
	Description        string                 `json:"description"`
	IndoorOutdoor      string                 `json:"indoor_outdoor"`
	TicketPriceVND     *int                   `json:"ticket_price_vnd"`
	PriceLevel         int                    `json:"price_level"`
	TypicalDurationMin int                    `json:"typical_duration_min"`
	OpeningHours       map[string][][2]string `json:"opening_hours"`
	OpeningHoursNote   *string                `json:"opening_hours_note"`
	Interests          []string               `json:"interests"`
	Photos             []string               `json:"photos"`
	Sources            []Source               `json:"sources"`
}

// MenuItem describes a priced item at a place.
type MenuItem struct {
	ItemID   string `json:"item_id"`
	PlaceID  string `json:"place_id"`
	Name     string `json:"name"`
	Kind     string `json:"kind"`
	PriceVND *int   `json:"price_vnd"`
}

// Catalog holds places and their menus.
type Catalog struct {
	places []Place
	menu   map[string][]MenuItem
}

// Load reads both exports and checks their references.
func Load(dir string) (*Catalog, error) {
	var ps []Place
	var items []MenuItem
	for _, f := range []struct {
		name   string
		target any
	}{{"places.json", &ps}, {"menu_items.json", &items}} {
		b, err := os.ReadFile(filepath.Join(dir, f.name)) // #nosec G304 -- the caller selects the catalog directory; filenames are fixed.
		if err != nil {
			return nil, err
		}
		if err = json.Unmarshal(b, f.target); err != nil {
			return nil, fmt.Errorf("%s: %w", f.name, err)
		}
	}
	if ps == nil || items == nil {
		return nil, fmt.Errorf("catalog files must contain arrays")
	}
	for i := range ps {
		if len(ps[i].Photos) == 0 {
			ps[i].Photos = defaultPhotos(ps[i].ID, ps[i].Category)
		}
	}
	c := &Catalog{places: ps, menu: make(map[string][]MenuItem)}
	ids := make(map[string]bool)
	for _, p := range ps {
		if p.ID == "" || ids[p.ID] {
			return nil, fmt.Errorf("missing or duplicate place id")
		}
		ids[p.ID] = true
	}
	for _, item := range items {
		if item.PriceVND == nil || *item.PriceVND < 0 {
			return nil, fmt.Errorf("invalid menu price for %q", item.ItemID)
		}
		if !ids[item.PlaceID] {
			return nil, fmt.Errorf("unknown menu place %q", item.PlaceID)
		}
		c.menu[item.PlaceID] = append(c.menu[item.PlaceID], item)
	}
	return c, nil
}

// Eligible reports whether a catalog place may be proposed as a candidate.
func (c *Catalog) Eligible(id string) bool {
	p, ok := c.Place(id)
	return ok && c.eligible(p)
}

func (c *Catalog) eligible(p Place) bool {
	if p.TicketPriceVND == nil || len(c.menu[p.ID]) == 0 {
		return false
	}
	for _, day := range weekdays {
		for _, interval := range p.OpeningHours[day] {
			start, end, ok := intervalMinutes(interval)
			if ok && start < end {
				return true
			}
		}
	}
	return false
}
