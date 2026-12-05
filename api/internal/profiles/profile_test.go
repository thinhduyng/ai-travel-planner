package profiles

import (
	"reflect"
	"strings"
	"testing"
)

func TestNormalizeInterestsTrimsAndPreservesOrder(t *testing.T) {
	got, err := NormalizeInterests([]string{"  museums ", "street food"})
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"museums", "street food"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("NormalizeInterests() = %#v, want %#v", got, want)
	}
}

func TestNormalizeInterestsRejectsInvalidLists(t *testing.T) {
	tests := []struct {
		name      string
		interests []string
	}{
		{name: "empty value", interests: []string{" "}},
		{name: "case insensitive duplicate", interests: []string{"Museums", " museums "}},
		{name: "too many values", interests: []string{"1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11"}},
		{name: "too many unicode characters", interests: []string{strings.Repeat("旅", 31)}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if _, err := NormalizeInterests(tt.interests); err == nil {
				t.Fatal("NormalizeInterests() error = nil, want invalid input")
			}
		})
	}
}

func TestNormalizeInterestsAllowsEmptyList(t *testing.T) {
	got, err := NormalizeInterests(nil)
	if err != nil {
		t.Fatal(err)
	}
	if got == nil || len(got) != 0 {
		t.Fatalf("NormalizeInterests(nil) = %#v, want non-nil empty slice", got)
	}
}
