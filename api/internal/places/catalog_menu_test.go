package places

import "testing"

func TestCatalogMenuReturnsCopyForKnownPlace(t *testing.T) {
	catalog := &Catalog{menu: map[string][]MenuItem{
		"place-1": {{ItemID: "item-1", PlaceID: "place-1", Name: "Tea"}},
	}}
	menu, ok := catalog.Menu("place-1")
	if !ok || len(menu) != 1 || menu[0].ItemID != "item-1" {
		t.Fatalf("Menu() = %#v, %v", menu, ok)
	}
	menu[0].Name = "changed"
	if catalog.menu["place-1"][0].Name != "Tea" {
		t.Fatal("Menu() exposed the catalog's mutable menu slice")
	}
}

func TestCatalogMenuRejectsUnknownPlace(t *testing.T) {
	catalog := &Catalog{menu: map[string][]MenuItem{}}
	menu, ok := catalog.Menu("unknown")
	if ok || menu != nil {
		t.Fatalf("Menu(unknown) = %#v, %v; want nil, false", menu, ok)
	}
}
