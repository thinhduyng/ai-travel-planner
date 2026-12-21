package drafts_test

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
	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
	"github.com/thinhduyng/ai-travel-planner/api/internal/planvalidation"
	"github.com/thinhduyng/ai-travel-planner/api/internal/server"
	"github.com/thinhduyng/ai-travel-planner/api/internal/sessions"
)

type memberVerifier struct{}

func (memberVerifier) Verify(_ context.Context, id, _ string) (string, error) { return id, nil }

func TestHTTPPostgresDraftLifecycle(t *testing.T) {
	dsn := os.Getenv("DATABASE_TEST_URL")
	if dsn == "" {
		t.Skip("DATABASE_TEST_URL is not set")
	}
	ctx := context.Background()
	admin, err := database.Open(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	schema := fmt.Sprintf("draft_http_%d", time.Now().UnixNano())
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
	_, err = db.ExecContext(ctx, `CREATE TABLE groups (id text PRIMARY KEY, cap_vnd bigint NOT NULL); CREATE TABLE group_members (group_id text NOT NULL REFERENCES groups(id), member_id text NOT NULL, cap_vnd bigint, PRIMARY KEY(group_id,member_id)); INSERT INTO groups VALUES ('g',200); INSERT INTO group_members VALUES ('g','alice',NULL),('g','bob',NULL)`)
	if err != nil {
		t.Fatal(err)
	}
	if err = drafts.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	for name, data := range map[string]string{"places.json": `[{"id":"a","ticket_price_vnd":60,"indoor_outdoor":"indoor","opening_hours":{"mon":[["09:00","18:00"]]}},{"id":"b","ticket_price_vnd":60,"indoor_outdoor":"indoor","opening_hours":{"mon":[["09:00","18:00"]]}}]`, "menu_items.json": `[{"place_id":"a","item_id":"x","kind":"ticket","price_vnd":60},{"place_id":"b","item_id":"y","kind":"ticket","price_vnd":60}]`} {
		if err = os.WriteFile(filepath.Join(dir, name), []byte(data), 0600); err != nil {
			t.Fatal(err)
		}
	}
	catalog, err := places.Load(dir)
	if err != nil {
		t.Fatal(err)
	}
	at := time.Date(2026, 12, 7, 9, 0, 0, 0, time.UTC)
	auth, err := authhttp.New(memberVerifier{}, sessions.New(time.Now), "https://example.com", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	h := server.New(server.Options{Auth: auth, Drafts: drafts.NewHandler(drafts.New(db, &planvalidation.Service{Catalog: catalog, Now: func() time.Time { return at }}))})
	request := func(method, path, body string, cookie *http.Cookie) *httptest.ResponseRecorder {
		t.Helper()
		r := httptest.NewRequest(method, "https://example.com"+path, strings.NewReader(body))
		r.Header.Set("Origin", "https://example.com")
		if cookie != nil {
			r.AddCookie(cookie)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	login := func(id string) *http.Cookie {
		t.Helper()
		w := request("POST", "/v1/sessions", fmt.Sprintf(`{"id":%q,"password":"x"}`, id), nil)
		if w.Code != 204 {
			t.Fatalf("login %s: %d %s", id, w.Code, w.Body.String())
		}
		return w.Result().Cookies()[0]
	}
	alice, bob, eve := login("alice"), login("bob"), login("eve")
	listDrafts := func(cookie *http.Cookie) []drafts.Draft {
		t.Helper()
		resp := request("GET", "/v1/groups/g/drafts", "", cookie)
		if resp.Code != 200 {
			t.Fatalf("list drafts got %d: %s", resp.Code, resp.Body.String())
		}
		var payload struct {
			Drafts []drafts.Draft `json:"drafts"`
		}
		if err := json.Unmarshal(resp.Body.Bytes(), &payload); err != nil {
			t.Fatal(err)
		}
		return payload.Drafts
	}
	listPlans := func(cookie *http.Cookie) []drafts.Plan {
		t.Helper()
		resp := request("GET", "/v1/groups/g/plans", "", cookie)
		if resp.Code != 200 {
			t.Fatalf("list plans got %d: %s", resp.Code, resp.Body.String())
		}
		var payload struct {
			Plans []drafts.Plan `json:"plans"`
		}
		if err := json.Unmarshal(resp.Body.Bytes(), &payload); err != nil {
			t.Fatal(err)
		}
		return payload.Plans
	}
	check := func(w *httptest.ResponseRecorder, status int) {
		t.Helper()
		if w.Code != status {
			t.Fatalf("got %d want %d: %s", w.Code, status, w.Body.String())
		}
	}
	w := request("POST", "/v1/groups/g/drafts", `{"candidate_place_ids":["a","b"]}`, alice)
	check(w, 201)
	var d drafts.Draft
	if err = json.Unmarshal(w.Body.Bytes(), &d); err != nil {
		t.Fatal(err)
	}
	if len(d.RunID) != 32 || w.Header().Get("X-Run-ID") != d.RunID {
		t.Fatalf("draft run ID = %q, header = %q, want one opaque 32-character ID", d.RunID, w.Header().Get("X-Run-ID"))
	}
	path := "/v1/drafts/" + d.ID
	planPath := "/v1/groups/g/plans/" + d.ID
	check(request("GET", path, "", bob), 403)
	check(request("POST", path+"/save", `{"version":1}`, bob), 403)
	check(request("GET", planPath, "", bob), 404)
	check(request("GET", "/v1/groups/g/drafts", "", eve), 403)
	check(request("GET", "/v1/groups/g/plans", "", eve), 403)
	if got := listDrafts(alice); len(got) != 1 || got[0].ID != d.ID {
		t.Fatalf("alice unfinished drafts before save: %+v", got)
	}
	if got := listDrafts(bob); len(got) != 0 {
		t.Fatalf("bob must not see alice's draft: %+v", got)
	}
	if got := listPlans(bob); len(got) != 0 {
		t.Fatalf("bob must not see unsaved plan in list: %+v", got)
	}
	w = request("POST", path+"/candidates/confirm", `{"version":1,"pinned_place_ids":["a"],"removed_place_ids":["b"]}`, alice)
	check(w, 200)
	bad := `{"version":2,"stops":[{"place_id":"a","start":"2026-12-07T09:00:00Z","end":"2026-12-07T10:00:00Z","selections":[{"member_id":"alice","item_id":"invented","quantity":1}]}]}`
	w = request("PUT", path+"/schedule", bad, alice)
	check(w, 200)
	check(request("POST", path+"/save", `{"version":3}`, alice), 422)
	check(request("GET", planPath, "", bob), 404)
	check(request("GET", "/v1/groups/g/drafts", "", eve), 403)
	check(request("GET", "/v1/groups/g/plans", "", eve), 403)
	if got := listDrafts(alice); len(got) != 1 || got[0].ID != d.ID {
		t.Fatalf("alice unfinished drafts before save: %+v", got)
	}
	if got := listDrafts(bob); len(got) != 0 {
		t.Fatalf("bob must not see alice's draft: %+v", got)
	}
	if got := listPlans(bob); len(got) != 0 {
		t.Fatalf("bob must not see unsaved plan in list: %+v", got)
	}
	good := `{"version":3,"stops":[{"place_id":"a","start":"2026-12-07T09:00:00Z","end":"2026-12-07T10:00:00Z","selections":[{"member_id":"alice","item_id":"x","quantity":1},{"member_id":"bob","item_id":"x","quantity":1}]}]}`
	check(request("PUT", path+"/schedule", good, alice), 200)
	check(request("GET", planPath, "", bob), 404)
	check(request("GET", "/v1/groups/g/drafts", "", eve), 403)
	check(request("GET", "/v1/groups/g/plans", "", eve), 403)
	if got := listDrafts(alice); len(got) != 1 || got[0].ID != d.ID {
		t.Fatalf("alice unfinished drafts before save: %+v", got)
	}
	if got := listDrafts(bob); len(got) != 0 {
		t.Fatalf("bob must not see alice's draft: %+v", got)
	}
	if got := listPlans(bob); len(got) != 0 {
		t.Fatalf("bob must not see unsaved plan in list: %+v", got)
	}
	w = request("POST", path+"/save", `{"version":4}`, alice)
	check(w, 200)
	var first drafts.Plan
	if err = json.Unmarshal(w.Body.Bytes(), &first); err != nil {
		t.Fatal(err)
	}
	w = request("POST", path+"/save", `{"version":4}`, alice)
	check(w, 200)
	var again drafts.Plan
	if err = json.Unmarshal(w.Body.Bytes(), &again); err != nil {
		t.Fatal(err)
	}
	if first.ID == "" || first.ID != again.ID {
		t.Fatalf("save not idempotent: %q %q", first.ID, again.ID)
	}
	check(request("GET", planPath, "", bob), 200)
	removedEdit := `{"version":4,"stops":[{"place_id":"b","start":"2026-12-07T09:00:00Z","end":"2026-12-07T10:00:00Z","selections":[{"member_id":"alice","item_id":"y","quantity":1},{"member_id":"bob","item_id":"y","quantity":1}]}]}`
	removedResponse := request("PUT", planPath, removedEdit, bob)
	check(removedResponse, 422)
	var removedError struct {
		Error struct {
			Details []planvalidation.Violation `json:"details"`
		} `json:"error"`
	}
	if err = json.Unmarshal(removedResponse.Body.Bytes(), &removedError); err != nil {
		t.Fatal(err)
	}
	foundRemoved := false
	for _, violation := range removedError.Error.Details {
		if violation.Rule == "removed" {
			foundRemoved = true
		}
	}
	if !foundRemoved {
		t.Fatalf("removed candidate violation missing: %s", removedResponse.Body.String())
	}
	if got := listDrafts(alice); len(got) != 0 {
		t.Fatalf("saved draft must leave unfinished drafts list: %+v", got)
	}
	if got := listPlans(alice); len(got) != 1 || got[0].ID != first.ID {
		t.Fatalf("alice saved plans list: %+v", got)
	}
	if got := listPlans(bob); len(got) != 1 || got[0].ID != first.ID {
		t.Fatalf("bob saved plans list: %+v", got)
	}
	check(request("GET", "/v1/groups/g/plans", "", eve), 403)
}
