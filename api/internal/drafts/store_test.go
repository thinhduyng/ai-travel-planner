package drafts

import (
	"context"
	"errors"
	"net/url"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/database"
	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
	"github.com/thinhduyng/ai-travel-planner/api/internal/planvalidation"
)

func TestCreateRejectsEmptyIdentity(t *testing.T) {
	s := New(nil, nil)
	_, err := s.Create(context.Background(), "", "g", "owner", nil)
	if !errors.Is(err, ErrInvalid) {
		t.Fatalf("got %v", err)
	}
	if _, err = s.ListPlans(context.Background(), "", "owner"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("ListPlans empty group: got %v", err)
	}
	if _, err = s.ListPlans(context.Background(), "g", ""); !errors.Is(err, ErrForbidden) {
		t.Fatalf("ListPlans empty actor: got %v", err)
	}
	if _, err = s.ListDrafts(context.Background(), "", "owner"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("ListDrafts empty group: got %v", err)
	}
	if _, err = s.ListDrafts(context.Background(), "g", ""); !errors.Is(err, ErrForbidden) {
		t.Fatalf("ListDrafts empty actor: got %v", err)
	}
}
func TestPostgresRejectsInvalidEditedSchedule(t *testing.T) {
	dsn := os.Getenv("DATABASE_TEST_URL")
	if dsn == "" {
		t.Skip("DATABASE_TEST_URL is not set")
	}
	ctx := context.Background()
	db, err := database.Open(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	schema := "draft_test_" + time.Now().Format("20060102150405000000000")
	if _, err = db.ExecContext(ctx, `CREATE SCHEMA `+schema); err != nil {
		t.Fatal(err)
	}
	admin := db
	defer func() { _, _ = admin.ExecContext(ctx, `DROP SCHEMA `+schema+` CASCADE`); _ = admin.Close() }()
	u, err := url.Parse(dsn)
	if err != nil {
		t.Fatal(err)
	}
	q := u.Query()
	q.Set("search_path", schema)
	u.RawQuery = q.Encode()
	isolated, err := database.Open(ctx, u.String())
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = isolated.Close() }()
	db = isolated
	if _, err = db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS groups (id text PRIMARY KEY, cap_vnd bigint NOT NULL); CREATE TABLE IF NOT EXISTS group_members (group_id text NOT NULL REFERENCES groups(id), member_id text NOT NULL, cap_vnd bigint, PRIMARY KEY(group_id,member_id))`); err != nil {
		t.Fatal(err)
	}
	if err = Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	id := time.Now().Format("20060102150405.000000000")
	group := "draft-test-" + id
	draft := "draft-" + id
	if _, err = db.ExecContext(ctx, `INSERT INTO groups VALUES ($1,100)`, group); err != nil {
		t.Fatal(err)
	}
	if _, err = db.ExecContext(ctx, `INSERT INTO group_members VALUES ($1,$2,NULL)`, group, "alice"); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = db.ExecContext(ctx, `DELETE FROM draft_plans WHERE draft_id=$1`, draft)
		_, _ = db.ExecContext(ctx, `DELETE FROM drafts WHERE id=$1`, draft)
		_, _ = db.ExecContext(ctx, `DELETE FROM group_members WHERE group_id=$1`, group)
		_, _ = db.ExecContext(ctx, `DELETE FROM groups WHERE id=$1`, group)
	}()
	dir := t.TempDir()
	for name, data := range map[string]string{"places.json": `[{"id":"a","ticket_price_vnd":60,"indoor_outdoor":"indoor","opening_hours":{"mon":[["09:00","18:00"]]}}]`, "menu_items.json": `[{"place_id":"a","item_id":"x","kind":"ticket","price_vnd":60}]`} {
		if err = os.WriteFile(filepath.Join(dir, name), []byte(data), 0600); err != nil {
			t.Fatal(err)
		}
	}
	catalog, err := places.Load(dir)
	if err != nil {
		t.Fatal(err)
	}
	at := time.Date(2026, 12, 7, 9, 0, 0, 0, time.UTC)
	service := &planvalidation.Service{Catalog: catalog, Now: func() time.Time { return at }}
	s := New(db, service)
	d, err := s.Create(ctx, draft, group, "alice", []string{"a"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.Get(ctx, draft, "bob"); !errors.Is(err, ErrForbidden) {
		t.Fatalf("nonowner: %v", err)
	}
	if list, err := s.ListDrafts(ctx, group, "alice"); err != nil || len(list) != 1 || list[0].ID != draft {
		t.Fatalf("alice ListDrafts before save: %+v, %v", list, err)
	}
	if list, err := s.ListPlans(ctx, group, "alice"); err != nil || len(list) != 0 {
		t.Fatalf("alice ListPlans before save: %+v, %v", list, err)
	}
	if _, err := s.ListDrafts(ctx, group, "bob"); !errors.Is(err, ErrForbidden) {
		t.Fatalf("nonmember ListDrafts: %v", err)
	}
	if _, err := s.ListPlans(ctx, group, "bob"); !errors.Is(err, ErrForbidden) {
		t.Fatalf("nonmember ListPlans: %v", err)
	}
	if _, err = s.Update(ctx, draft, "alice", d.Version, nil); !errors.Is(err, ErrConflict) {
		t.Fatalf("unconfirmed: %v", err)
	}
	d, err = s.Confirm(ctx, draft, "alice", d.Version, []string{"a"}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.Update(ctx, draft, "alice", d.Version, []planvalidation.Stop{{Start: time.Date(10000, 1, 1, 0, 0, 0, 0, time.UTC)}}); !errors.Is(err, ErrInvalid) {
		t.Fatalf("unencodable schedule: %v", err)
	}
	d, err = s.Update(ctx, draft, "alice", d.Version, []planvalidation.Stop{{PlaceID: "a", Start: at, End: at.Add(time.Hour), Selections: []planvalidation.Selection{{MemberID: "alice", ItemID: "invented", Quantity: 1}}}})
	if err != nil {
		t.Fatal(err)
	}
	_, result, err := s.Save(ctx, draft, "alice", d.Version)
	if !errors.Is(err, ErrValidation) || len(result.Violations) == 0 {
		t.Fatalf("invalid save: %v %+v", err, result)
	}
	if _, err = s.GetPlan(ctx, group, draft, "alice"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("invalid plan published: %v", err)
	}
	if _, err = s.Update(ctx, draft, "alice", d.Version-1, nil); !errors.Is(err, ErrConflict) {
		t.Fatalf("stale update: %v", err)
	}
	d.Stops[0].Selections[0].ItemID = "x"
	d, err = s.Update(ctx, draft, "alice", d.Version, d.Stops)
	if err != nil {
		t.Fatal(err)
	}
	var wg sync.WaitGroup
	plans := make([]Plan, 2)
	errs := make([]error, 2)
	for i := range plans {
		wg.Add(1)
		go func(i int) { defer wg.Done(); plans[i], _, errs[i] = s.Save(ctx, draft, "alice", d.Version) }(i)
	}
	wg.Wait()
	for i, e := range errs {
		if e != nil {
			t.Fatalf("concurrent save %d: %v", i, e)
		}
	}
	plan := plans[0]
	if plans[1].ID != plan.ID {
		t.Fatal("concurrent saves returned different plans")
	}
	again, _, err := s.Save(ctx, draft, "alice", d.Version)
	if err != nil || again.ID != plan.ID {
		t.Fatalf("repeated save: %v", err)
	}
	if _, err = s.GetPlan(ctx, group, plan.ID, "bob"); !errors.Is(err, ErrForbidden) {
		t.Fatalf("nonmember: %v", err)
	}
	if _, err = s.GetPlan(ctx, group, plan.ID, "alice"); err != nil {
		t.Fatal(err)
	}
	if list, err := s.ListDrafts(ctx, group, "alice"); err != nil || len(list) != 0 {
		t.Fatalf("alice ListDrafts after save: %+v, %v", list, err)
	}
	if list, err := s.ListPlans(ctx, group, "alice"); err != nil || len(list) != 1 || list[0].ID != plan.ID {
		t.Fatalf("alice ListPlans after save: %+v, %v", list, err)
	}
}
