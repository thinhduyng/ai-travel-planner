package places

import "testing"

func TestSearchHoursAndFilters(t *testing.T) {
	c, err := Load(fixture(t, `[{"id":"x","category":"museum","district":"D","price_level":2,"ticket_price_vnd":0,"opening_hours":{"mon":[["09:00","11:00"],["14:00","20:00"]],"tue":[],"wed":[["00:00","24:00"]],"sun":[["17:00","26:00"]]}}]`, `[{"place_id":"x","price_vnd":0}]`))
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		day, time string
		want      int
	}{{"mon", "01:59", 1}, {"mon", "02:00", 0}, {"mon", "09:00", 1}, {"mon", "11:00", 0}, {"mon", "13:00", 0}, {"mon", "14:00", 1}, {"mon", "20:00", 0}, {"tue", "10:00", 0}, {"wed", "23:59", 1}, {"sun", "17:00", 1}} {
		t.Run(tc.day+tc.time, func(t *testing.T) {
			got := c.Search(Filter{Category: "museum", District: "D", PriceLevel: 2, Weekday: tc.day, Time: tc.time})
			if len(got) != tc.want {
				t.Fatalf("got %d want %d", len(got), tc.want)
			}
		})
	}
	if got := c.Search(Filter{Category: "other"}); len(got) != 0 {
		t.Fatal(got)
	}
}
