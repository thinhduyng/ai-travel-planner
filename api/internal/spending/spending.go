// Package spending computes deterministic costs from trusted catalog items.
package spending

import (
	"fmt"
	"math"

	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
)

// Selection identifies a member's selected catalog item and positive quantity.
type Selection struct {
	MemberID string
	PlaceID  string
	ItemID   string
	Quantity int64
}

// Result contains calculated spending and cap violations in integer VND.
type Result struct {
	MemberVND       map[string]int64
	TotalVND        int64
	EffectiveCapVND *int64
	MemberExceeded  map[string]bool
	GroupExceeded   bool
}

// Calculate treats unset caps as unlimited and applies the lowest set cap to
// the group total. It charges selected menu items only, not display ticket prices.
// The caller supplies the authorized membership and trusted catalog.
func Calculate(c *places.Catalog, groupCap *int64, members map[string]*int64, selections []Selection) (Result, error) {
	result := Result{MemberVND: make(map[string]int64, len(members)), MemberExceeded: make(map[string]bool, len(members))}
	if c == nil {
		return Result{}, fmt.Errorf("missing catalog")
	}
	setCap := func(limit *int64) error {
		if limit == nil {
			return nil
		}
		if *limit < 0 {
			return fmt.Errorf("negative cap")
		}
		if result.EffectiveCapVND == nil || *limit < *result.EffectiveCapVND {
			value := *limit
			result.EffectiveCapVND = &value
		}
		return nil
	}
	if err := setCap(groupCap); err != nil {
		return Result{}, err
	}
	for member, cap := range members {
		if member == "" {
			return Result{}, fmt.Errorf("empty member")
		}
		if err := setCap(cap); err != nil {
			return Result{}, err
		}
		result.MemberVND[member] = 0
	}
	for _, s := range selections {
		if _, ok := members[s.MemberID]; !ok || s.Quantity <= 0 {
			return Result{}, fmt.Errorf("invalid selection")
		}
		item, ok := c.Item(s.PlaceID, s.ItemID)
		if !ok || item.PriceVND == nil || *item.PriceVND < 0 {
			return Result{}, fmt.Errorf("invalid item at place")
		}
		price := int64(*item.PriceVND)
		if price > 0 && s.Quantity > math.MaxInt64/price {
			return Result{}, fmt.Errorf("cost overflow")
		}
		cost := price * s.Quantity
		if cost > math.MaxInt64-result.TotalVND || cost > math.MaxInt64-result.MemberVND[s.MemberID] {
			return Result{}, fmt.Errorf("cost overflow")
		}
		result.TotalVND += cost
		result.MemberVND[s.MemberID] += cost
	}
	for member, cap := range members {
		result.MemberExceeded[member] = cap != nil && result.MemberVND[member] > *cap
	}
	result.GroupExceeded = result.EffectiveCapVND != nil && result.TotalVND > *result.EffectiveCapVND
	return result, nil
}
