package server_test

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/database"
	"github.com/thinhduyng/ai-travel-planner/api/internal/drafts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/grouphttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/groupstore"
	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
	"github.com/thinhduyng/ai-travel-planner/api/internal/planvalidation"
	"github.com/thinhduyng/ai-travel-planner/api/internal/server"
	"github.com/thinhduyng/ai-travel-planner/api/internal/sessions"
)

type flowVerifier struct{}

func (flowVerifier) Verify(_ context.Context, id, _ string) (string, error) { return id, nil }

func TestTwoAccountLoginGroupInviteDraftSave(t *testing.T) {
	dsn := os.Getenv("DATABASE_TEST_URL")
	if dsn == "" {
		t.Skip("DATABASE_TEST_URL is not set")
	}
	ctx := context.Background()
	admin, err := database.Open(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	schema := fmt.Sprintf("two_acct_%d", time.Now().UnixNano())
	if _, err = admin.ExecContext(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = admin.ExecContext(ctx, "DROP SCHEMA "+schema+" CASCADE"); _ = admin.Close() })
	u, err := url.Parse(dsn)
	if err != nil {
		t.Fatal(err)
	}
	q := u.Query()
	q.Set("search_path", schema)
	u.RawQuery = q.Encode()
	db, err := database.Open(ctx, u.String())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	if err = database.Migrate(ctx, db, []database.Migration{
		{Name: "groups", SQL: groupstore.Migration},
		{Name: "invites", SQL: groupstore.InvitationMigration},
	}); err != nil {
		t.Fatal(err)
	}
	if err = drafts.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	for name, data := range map[string]string{
		"places.json":     `[{"id":"a","ticket_price_vnd":60,"indoor_outdoor":"indoor","opening_hours":{"mon":[["09:00","18:00"]]}},{"id":"b","ticket_price_vnd":10,"indoor_outdoor":"indoor","opening_hours":{"mon":[["09:00","18:00"]]}},{"id":"c","ticket_price_vnd":0,"indoor_outdoor":"outdoor","opening_hours":{"mon":[["09:00","18:00"]]}}]`,
		"menu_items.json": `[{"place_id":"a","item_id":"x","kind":"ticket","price_vnd":60},{"place_id":"b","item_id":"y","kind":"ticket","price_vnd":10},{"place_id":"c","item_id":"z","kind":"meal","price_vnd":20}]`,
	} {
		if err = os.WriteFile(filepath.Join(dir, name), []byte(data), 0600); err != nil {
			t.Fatal(err)
		}
	}
	catalog, err := places.Load(dir)
	if err != nil {
		t.Fatal(err)
	}
	at := time.Date(2026, 12, 7, 9, 0, 0, 0, time.UTC)
	auth, err := authhttp.New(flowVerifier{}, sessions.New(time.Now), "https://example.com", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	h := server.New(server.Options{
		Auth:    auth,
		Groups:  grouphttp.New(groupstore.New(db)),
		Drafts:  drafts.NewHandler(drafts.New(db, &planvalidation.Service{Catalog: catalog, Now: func() time.Time { return at }})),
		Catalog: catalog,
	})
	requestWithOrigin := func(method, path, body string, cookie *http.Cookie, origin string) *httptest.ResponseRecorder {
		t.Helper()
		r := httptest.NewRequest(method, "https://example.com"+path, strings.NewReader(body))
		if origin != "" {
			r.Header.Set("Origin", origin)
		}
		if cookie != nil {
			r.AddCookie(cookie)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	request := func(method, path, body string, cookie *http.Cookie) *httptest.ResponseRecorder {
		return requestWithOrigin(method, path, body, cookie, "https://example.com")
	}
	check := func(w *httptest.ResponseRecorder, status int) {
		t.Helper()
		if w.Code != status {
			t.Fatalf("got %d want %d: %s", w.Code, status, w.Body.String())
		}
	}
	assertValidationFailure := func(w *httptest.ResponseRecorder, rules ...string) {
		t.Helper()
		check(w, http.StatusUnprocessableEntity)
		var payload struct {
			Error struct {
				Code    string `json:"code"`
				Details []struct {
					Rule string `json:"rule"`
				} `json:"details"`
			} `json:"error"`
		}
		if err := json.Unmarshal(w.Body.Bytes(), &payload); err != nil {
			t.Fatal(err)
		}
		if payload.Error.Code != "validation_failed" {
			t.Fatalf("error code = %q, want validation_failed", payload.Error.Code)
		}
		found := make(map[string]bool, len(payload.Error.Details))
		for _, detail := range payload.Error.Details {
			found[detail.Rule] = true
		}
		for _, rule := range rules {
			if !found[rule] {
				t.Fatalf("validation details do not contain rule %q: %s", rule, w.Body.String())
			}
		}
	}
	login := func(id string) *http.Cookie {
		t.Helper()
		w := request("POST", "/v1/sessions", fmt.Sprintf(`{"id":%q,"password":"x"}`, id), nil)
		check(w, 204)
		return w.Result().Cookies()[0]
	}
	alice, bob, eve := login("alice"), login("bob"), login("eve")
	check(request("GET", "/v1/places", "", nil), 200)
	check(request("GET", "/v1/places/a", "", nil), 200)
	check(request("POST", "/v1/groups", `{"total_cap_vnd":200}`, nil), 401)
	check(requestWithOrigin("POST", "/v1/groups", `{"total_cap_vnd":200}`, alice, "https://evil.example"), 403)

	w := request("POST", "/v1/groups", `{"total_cap_vnd":200}`, alice)
	check(w, 201)
	var group struct {
		ID string `json:"id"`
	}
	if err = json.Unmarshal(w.Body.Bytes(), &group); err != nil {
		t.Fatal(err)
	}
	groupPath := "/v1/groups/" + group.ID
	w = request("POST", groupPath+"/invites", "", alice)
	check(w, 201)
	if got := w.Header().Get("Cache-Control"); got != "no-store" {
		t.Fatalf("invite Cache-Control = %q, want no-store", got)
	}
	var invite struct {
		Token string `json:"token"`
	}
	if err = json.Unmarshal(w.Body.Bytes(), &invite); err != nil {
		t.Fatal(err)
	}
	invitePath := "/v1/group-invites/" + invite.Token + "/join"
	check(request("POST", invitePath, "", bob), 200)
	check(request("POST", invitePath, "", eve), 400)
	check(request("GET", groupPath, "", bob), 200)
	check(request("GET", groupPath, "", eve), 403)
	check(request("PUT", groupPath+"/members/bob/cap", `{"cap_vnd":60}`, alice), 403)
	check(request("PUT", groupPath+"/members/alice/cap", `{"cap_vnd":60}`, alice), 204)
	check(request("PUT", groupPath+"/members/bob/cap", `{"cap_vnd":60}`, bob), 204)
	check(request("PUT", groupPath+"/cap", `{"total_cap_vnd":100}`, bob), 204)
	check(requestWithOrigin("PUT", groupPath+"/cap", `{"total_cap_vnd":200}`, alice, "https://evil.example"), 403)

	check(request("POST", groupPath+"/drafts", `{"candidate_place_ids":["a"]}`, nil), 401)
	check(request("POST", groupPath+"/drafts", `{"candidate_place_ids":["missing"]}`, alice), 400)
	w = request("POST", groupPath+"/drafts", `{"candidate_place_ids":["a"]}`, alice)
	check(w, 201)
	var d drafts.Draft
	if err = json.Unmarshal(w.Body.Bytes(), &d); err != nil {
		t.Fatal(err)
	}
	path := "/v1/drafts/" + d.ID
	planPath := groupPath + "/plans/" + d.ID
	check(request("GET", path, "", bob), 403)
	check(request("GET", path, "", eve), 403)
	check(request("GET", planPath, "", bob), 404)
	check(request("POST", path+"/save", `{"version":1}`, alice), 409)
	check(request("POST", path+"/candidates/confirm", `{"version":1,"pinned_place_ids":["a"],"removed_place_ids":["a"]}`, alice), 400)
	check(request("POST", path+"/candidates/confirm", `{"version":1,"pinned_place_ids":["missing"],"removed_place_ids":[]}`, alice), 400)
	w = request("POST", path+"/candidates/confirm", `{"version":1,"pinned_place_ids":["a"],"removed_place_ids":[]}`, alice)
	check(w, 200)
	var confirmed drafts.Draft
	if err = json.Unmarshal(w.Body.Bytes(), &confirmed); err != nil {
		t.Fatal(err)
	}
	if confirmed.State != "schedule_pending" || confirmed.Version != 2 {
		t.Fatalf("confirmed draft = state %q version %d, want schedule_pending version 2", confirmed.State, confirmed.Version)
	}
	check(request("POST", path+"/candidates/confirm", `{"version":1,"pinned_place_ids":[],"removed_place_ids":[]}`, alice), 409)
	check(request("PUT", path+"/schedule", `{"version":1,"stops":[]}`, alice), 409)
	check(request("POST", path+"/save", `{"version":2}`, bob), 403)

	badItem := `{"version":2,"stops":[{"place_id":"a","start":"2026-12-07T09:00:00Z","end":"2026-12-07T10:00:00Z","selections":[{"member_id":"alice","item_id":"invented","quantity":1},{"member_id":"bob","item_id":"invented","quantity":1}]}]}`
	w = request("PUT", path+"/schedule", badItem, alice)
	check(w, 200)
	var invalidSchedule drafts.Draft
	if err = json.Unmarshal(w.Body.Bytes(), &invalidSchedule); err != nil {
		t.Fatal(err)
	}
	if invalidSchedule.Version != 3 || len(invalidSchedule.Result.Violations) == 0 {
		t.Fatalf("invalid schedule was not retained with validation details: %+v", invalidSchedule)
	}
	assertValidationFailure(request("POST", path+"/save", `{"version":3}`, alice), "admission")
	check(request("GET", planPath, "", bob), 404)

	good := `{"version":3,"stops":[{"place_id":"a","start":"2026-12-07T09:00:00Z","end":"2026-12-07T10:00:00Z","selections":[{"member_id":"alice","item_id":"x","quantity":1},{"member_id":"bob","item_id":"x","quantity":1}]}]}`
	w = request("PUT", path+"/schedule", good, alice)
	check(w, 200)
	var reviewed drafts.Draft
	if err = json.Unmarshal(w.Body.Bytes(), &reviewed); err != nil {
		t.Fatal(err)
	}
	if reviewed.State != "review" || reviewed.Version != 4 {
		t.Fatalf("review draft = state %q version %d, want review version 4", reviewed.State, reviewed.Version)
	}
	check(request("PUT", path+"/schedule", good, alice), 409)
	assertValidationFailure(request("POST", path+"/save", `{"version":4}`, alice), "group_cap")
	check(request("GET", planPath, "", bob), 404)
	check(request("PUT", groupPath+"/cap", `{"total_cap_vnd":120}`, bob), 204)
	w = request("POST", path+"/save", `{"version":4}`, alice)
	check(w, 200)
	var first drafts.Plan
	if err = json.Unmarshal(w.Body.Bytes(), &first); err != nil {
		t.Fatal(err)
	}
	if first.ID == "" || first.Version != 4 || len(first.Stops) != 1 {
		t.Fatalf("saved plan = %+v", first)
	}
	w = request("POST", path+"/save", `{"version":4}`, alice)
	check(w, 200)
	var repeated drafts.Plan
	if err = json.Unmarshal(w.Body.Bytes(), &repeated); err != nil {
		t.Fatal(err)
	}
	if repeated.ID != first.ID {
		t.Fatalf("repeated Save created a different plan: %q != %q", first.ID, repeated.ID)
	}
	check(request("POST", path+"/save", `{"version":3}`, alice), 409)
	check(request("GET", groupPath+"/plans/"+first.ID, "", bob), 200)
	check(request("GET", groupPath+"/plans/"+first.ID, "", eve), 403)
	check(request("GET", path, "", bob), 403)
	check(request("GET", path, "", alice), 200)
	check(request("PUT", path+"/schedule", good, alice), 409)

	check(request("PUT", groupPath+"/members/bob/cap", `{"cap_vnd":59}`, bob), 204)
	w = request("POST", groupPath+"/drafts", `{"candidate_place_ids":["a"]}`, alice)
	check(w, 201)
	var second drafts.Draft
	if err = json.Unmarshal(w.Body.Bytes(), &second); err != nil {
		t.Fatal(err)
	}
	secondPath := "/v1/drafts/" + second.ID
	check(request("POST", secondPath+"/candidates/confirm", `{"version":1,"pinned_place_ids":["a"],"removed_place_ids":[]}`, alice), 200)
	secondSchedule := `{"version":2,"stops":[{"place_id":"a","start":"2026-12-07T09:00:00Z","end":"2026-12-07T10:00:00Z","selections":[{"member_id":"alice","item_id":"x","quantity":1},{"member_id":"bob","item_id":"x","quantity":1}]}]}`
	w = request("PUT", secondPath+"/schedule", secondSchedule, alice)
	check(w, 200)
	var secondReview drafts.Draft
	if err = json.Unmarshal(w.Body.Bytes(), &secondReview); err != nil {
		t.Fatal(err)
	}
	assertValidationFailure(
		request("POST", secondPath+"/save", fmt.Sprintf(`{"version":%d}`, secondReview.Version), alice),
		"personal_cap",
	)
	check(request("PUT", groupPath+"/members/bob/cap", `{"cap_vnd":60}`, bob), 204)
	w = request("POST", secondPath+"/save", fmt.Sprintf(`{"version":%d}`, secondReview.Version), alice)
	check(w, 200)
	check(request("GET", groupPath+"/plans", "", alice), 200)
	check(request("GET", groupPath+"/plans", "", bob), 200)

	w = request("POST", groupPath+"/drafts", `{"candidate_place_ids":["a","b"]}`, alice)
	check(w, 201)
	var pinDraft drafts.Draft
	if err = json.Unmarshal(w.Body.Bytes(), &pinDraft); err != nil {
		t.Fatal(err)
	}
	pinPath := "/v1/drafts/" + pinDraft.ID
	check(request("POST", pinPath+"/candidates/confirm", `{"version":1,"pinned_place_ids":["a"],"removed_place_ids":["b"]}`, alice), 200)
	removedSchedule := `{"version":2,"stops":[{"place_id":"b","start":"2026-12-07T09:00:00Z","end":"2026-12-07T10:00:00Z","selections":[{"member_id":"alice","item_id":"y","quantity":1},{"member_id":"bob","item_id":"y","quantity":1}]}]}`
	w = request("PUT", pinPath+"/schedule", removedSchedule, alice)
	check(w, 200)
	assertValidationFailure(request("POST", pinPath+"/save", `{"version":3}`, alice), "pinned", "removed")
	check(request("GET", groupPath+"/plans/"+pinDraft.ID, "", bob), 404)
	pinnedSchedule := `{"version":3,"stops":[{"place_id":"a","start":"2026-12-07T09:00:00Z","end":"2026-12-07T10:00:00Z","selections":[{"member_id":"alice","item_id":"x","quantity":1},{"member_id":"bob","item_id":"x","quantity":1}]}]}`
	w = request("PUT", pinPath+"/schedule", pinnedSchedule, alice)
	check(w, 200)
	w = request("POST", pinPath+"/save", `{"version":4}`, alice)
	check(w, 200)

	w = request("POST", groupPath+"/drafts", `{"candidate_place_ids":["c"]}`, alice)
	check(w, 201)
	var outdoorDraft drafts.Draft
	if err = json.Unmarshal(w.Body.Bytes(), &outdoorDraft); err != nil {
		t.Fatal(err)
	}
	outdoorPath := "/v1/drafts/" + outdoorDraft.ID
	check(request("POST", outdoorPath+"/candidates/confirm", `{"version":1,"pinned_place_ids":["c"],"removed_place_ids":[]}`, alice), 200)
	outdoorScheduleMissingMember := `{"version":2,"stops":[{"place_id":"c","start":"2026-12-07T09:00:00Z","end":"2026-12-07T10:00:00Z","selections":[{"member_id":"alice","item_id":"z","quantity":1}]}]}`
	w = request("PUT", outdoorPath+"/schedule", outdoorScheduleMissingMember, alice)
	check(w, 200)
	var missingMemberReview drafts.Draft
	if err = json.Unmarshal(w.Body.Bytes(), &missingMemberReview); err != nil {
		t.Fatal(err)
	}
	assertValidationFailure(
		request("POST", outdoorPath+"/save", fmt.Sprintf(`{"version":%d}`, missingMemberReview.Version), alice),
		"member_selection",
		"forecast",
	)
	outdoorSchedule := `{"version":3,"stops":[{"place_id":"c","start":"2026-12-07T09:00:00Z","end":"2026-12-07T10:00:00Z","selections":[{"member_id":"alice","item_id":"z","quantity":1},{"member_id":"bob","item_id":"z","quantity":1}]}]}`
	w = request("PUT", outdoorPath+"/schedule", outdoorSchedule, alice)
	check(w, 200)
	var outdoorReview drafts.Draft
	if err = json.Unmarshal(w.Body.Bytes(), &outdoorReview); err != nil {
		t.Fatal(err)
	}
	assertValidationFailure(
		request("POST", outdoorPath+"/save", fmt.Sprintf(`{"version":%d}`, outdoorReview.Version), alice),
		"forecast",
	)
	check(request("GET", groupPath+"/plans/"+outdoorDraft.ID, "", bob), 404)

	w = request("GET", groupPath+"/plans", "", bob)
	check(w, 200)
	var plans struct {
		Plans []drafts.Plan `json:"plans"`
	}
	if err = json.Unmarshal(w.Body.Bytes(), &plans); err != nil {
		t.Fatal(err)
	}
	if len(plans.Plans) != 3 {
		t.Fatalf("published plans = %d, want 3 (the outdoor draft must remain private)", len(plans.Plans))
	}
	w = request("GET", groupPath+"/drafts", "", bob)
	check(w, 200)
	var bobDrafts struct {
		Drafts []drafts.Draft `json:"drafts"`
	}
	if err = json.Unmarshal(w.Body.Bytes(), &bobDrafts); err != nil {
		t.Fatal(err)
	}
	if len(bobDrafts.Drafts) != 0 {
		t.Fatalf("member can see another member's private drafts: %+v", bobDrafts.Drafts)
	}
	check(request("GET", groupPath+"/drafts", "", eve), 403)

	check(request("POST", "/v1/sessions/logout", "", bob), 204)
	check(request("GET", groupPath, "", bob), 401)
}
