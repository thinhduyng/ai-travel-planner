package groupstore

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"

	"github.com/thinhduyng/ai-travel-planner/api/internal/database"
	"github.com/thinhduyng/ai-travel-planner/api/internal/groups"
)

func TestInvalidCreateOffline(t *testing.T) {
	s := New(nil)
	for _, tc := range []struct {
		id      string
		members []string
		cap     int64
	}{
		{"", []string{"a"}, 0}, {"g", nil, 0}, {"g", []string{""}, 0}, {"g", []string{"a", "a"}, 0}, {"g", []string{"a"}, -1},
	} {
		if err := s.Create(context.Background(), tc.id, tc.members, tc.cap); !errors.Is(err, groups.ErrInvalid) {
			t.Errorf("Create(%q, %v, %d) = %v", tc.id, tc.members, tc.cap, err)
		}
	}
	if _, err := s.List(context.Background(), ""); !errors.Is(err, groups.ErrForbidden) {
		t.Errorf("List(\"\") = %v, want ErrForbidden", err)
	}
}

func TestPostgresGroups(t *testing.T) {
	dsn := os.Getenv("DATABASE_TEST_URL")
	if dsn == "" {
		t.Skip("DATABASE_TEST_URL is not set")
	}
	ctx := context.Background()
	db, err := database.Open(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = db.Close() }()
	conn, err := db.Conn(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = conn.Close() }()
	migration, err := os.ReadFile("001_groups.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := string(migration)
	for _, table := range []string{"groups", "group_members"} {
		old := "CREATE TABLE " + table + " ("
		if !strings.Contains(sql, old) {
			t.Fatalf("missing %s", old)
		}
		sql = strings.Replace(sql, old, "CREATE TEMP TABLE "+table+" (", 1)
	}
	if _, err := conn.ExecContext(ctx, sql); err != nil {
		t.Fatal(err)
	}
	s := New(conn)
	if err := s.Create(ctx, "one", []string{"alice", "bob"}, 100); err != nil {
		t.Fatal(err)
	}
	if err := s.Create(ctx, "one", []string{"x"}, 0); !errors.Is(err, groups.ErrExists) {
		t.Fatalf("duplicate: %v", err)
	}
	for _, tc := range []struct {
		id, actor string
		want      error
	}{{"missing", "alice", groups.ErrNotFound}, {"one", "mallory", groups.ErrForbidden}} {
		if _, err := s.Get(ctx, tc.id, tc.actor); !errors.Is(err, tc.want) {
			t.Errorf("Get: %v", err)
		}
		if err := s.SetGroupCap(ctx, tc.id, tc.actor, -1); !errors.Is(err, tc.want) {
			t.Errorf("SetGroupCap: %v", err)
		}
		if err := s.SetPersonalCap(ctx, tc.id, tc.actor, tc.actor, -1); !errors.Is(err, tc.want) {
			t.Errorf("SetPersonalCap: %v", err)
		}
	}
	if err := s.SetPersonalCap(ctx, "one", "alice", "bob", 1); !errors.Is(err, groups.ErrForbidden) {
		t.Fatal(err)
	}
	if err := s.SetPersonalCap(ctx, "one", "alice", "alice", -1); !errors.Is(err, groups.ErrInvalid) {
		t.Fatal(err)
	}
	if err := s.SetGroupCap(ctx, "one", "alice", -1); !errors.Is(err, groups.ErrInvalid) {
		t.Fatal(err)
	}
	if err := s.SetPersonalCap(ctx, "one", "alice", "alice", 0); err != nil {
		t.Fatal(err)
	}
	if err := s.SetGroupCap(ctx, "one", "bob", 120); err != nil {
		t.Fatal(err)
	}
	g, err := s.Get(ctx, "one", "bob")
	if err != nil {
		t.Fatal(err)
	}
	if g.CapVND != 120 || len(g.Members) != 2 || g.Members["alice"] == nil || *g.Members["alice"] != 0 || g.Members["bob"] != nil {
		t.Fatalf("unexpected group: %+v", g)
	}
	*g.Members["alice"] = 99
	delete(g.Members, "bob")
	g, err = New(conn).Get(ctx, "one", "alice")
	if err != nil || len(g.Members) != 2 || *g.Members["alice"] != 0 {
		t.Fatalf("snapshot/persistence: %+v, %v", g, err)
	}
	if err := s.Create(ctx, "two", []string{"alice"}, 300); err != nil {
		t.Fatal(err)
	}
	aliceGroups, err := s.List(ctx, "alice")
	if err != nil || len(aliceGroups) != 2 || aliceGroups[0].ID != "one" || aliceGroups[1].ID != "two" {
		t.Fatalf("alice List: %+v, %v", aliceGroups, err)
	}
	bobGroups, err := s.List(ctx, "bob")
	if err != nil || len(bobGroups) != 1 || bobGroups[0].ID != "one" || bobGroups[0].Group.CapVND != 120 {
		t.Fatalf("bob List: %+v, %v", bobGroups, err)
	}
	malloryGroups, err := s.List(ctx, "mallory")
	if err != nil || len(malloryGroups) != 0 {
		t.Fatalf("mallory List: %+v, %v", malloryGroups, err)
	}
}
