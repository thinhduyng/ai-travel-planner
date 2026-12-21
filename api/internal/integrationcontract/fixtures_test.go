// Package integrationcontract checks teammate fixtures against backend wire types.
package integrationcontract

import (
	"bytes"
	"encoding/json"
	"os"
	"reflect"
	"testing"

	"github.com/thinhduyng/ai-travel-planner/api/internal/drafts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/planvalidation"
)

func TestIntegrationFixturesMatchWireTypes(t *testing.T) {
	data, err := os.ReadFile("../../../docs/integration/pa3-v1/fixtures.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixtures map[string]json.RawMessage
	if err = json.Unmarshal(data, &fixtures); err != nil {
		t.Fatal(err)
	}
	var created, review drafts.Draft
	var saved drafts.Plan
	decode := func(name string, target any) {
		t.Helper()
		raw, ok := fixtures[name]
		if !ok {
			t.Fatalf("missing fixture %s", name)
		}
		d := json.NewDecoder(bytes.NewReader(raw))
		d.DisallowUnknownFields()
		if err := d.Decode(target); err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		// Also compare marshaled JSON so missing/renamed Go tags cannot silently pass.
		actual, err := json.Marshal(target)
		if err != nil {
			t.Fatal(err)
		}
		var a, b any
		if err = json.Unmarshal(actual, &a); err != nil {
			t.Fatal(err)
		}
		if err = json.Unmarshal(raw, &b); err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(a, b) {
			t.Fatalf("%s does not round-trip backend wire shape: %s", name, actual)
		}
	}
	decode("created_draft", &created)
	decode("review_draft", &review)
	decode("saved_plan", &saved)
	if created.Version != 1 || created.State != "candidates_pending" || review.Version != 3 || review.State != "review" || saved.Version != review.Version || saved.DraftID != review.ID {
		t.Fatal("fixture lifecycle mismatch")
	}
	if created.Result.Violations != nil || created.Result.MemberVND != nil {
		t.Fatal("initial result must reflect current null wire collections")
	}
	if len(review.Result.Violations) != 0 || review.Result.TotalVND != 60000 || !reflect.DeepEqual(review.Stops, saved.Stops) {
		t.Fatal("review/save fixture mismatch")
	}
	var update struct {
		Version int64                 `json:"version"`
		Stops   []planvalidation.Stop `json:"stops"`
	}
	decode("update_request", &update)
	if update.Version+1 != review.Version || !reflect.DeepEqual(update.Stops, review.Stops) {
		t.Fatal("update fixture mismatch")
	}
}
