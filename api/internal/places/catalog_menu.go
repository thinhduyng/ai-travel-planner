package places

// Menu returns a copy of the trusted menu entries for a place.
func (c *Catalog) Menu(placeID string) ([]MenuItem, bool) {
	items, ok := c.menu[placeID]
	if !ok {
		return nil, false
	}
	return append([]MenuItem(nil), items...), true
}
