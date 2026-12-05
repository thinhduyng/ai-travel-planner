package groupstore

import (
	"context"
	"crypto/sha256"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/database"
	"github.com/thinhduyng/ai-travel-planner/api/internal/groups"
)

func TestInvalidInvitationsOffline(t *testing.T) {
	s := New(nil)
	ctx := context.Background()
	if _, err := s.CreateInvitation(ctx, "", "alice", time.Now().Add(time.Hour)); !errors.Is(err, groups.ErrInvalid) {
		t.Fatal(err)
	}
	if _, err := s.CreateInvitation(ctx, "g", "", time.Now().Add(time.Hour)); !errors.Is(err, groups.ErrInvalid) {
		t.Fatal(err)
	}
	if _, err := s.CreateInvitation(ctx, "g", "alice", time.Time{}); !errors.Is(err, groups.ErrInvalid) {
		t.Fatal(err)
	}
	if _, err := s.RedeemInvitation(ctx, "", "alice"); !errors.Is(err, groups.ErrInvalid) {
		t.Fatal(err)
	}
	if _, err := s.RedeemInvitation(ctx, "token", ""); !errors.Is(err, groups.ErrInvalid) {
		t.Fatal(err)
	}
}

func TestPostgresInvitations(t *testing.T) {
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
	for _, file := range []string{"001_groups.sql", "002_invitations.sql"} {
		migration, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		sql := string(migration)
		for _, table := range []string{"groups", "group_members", "group_invitations"} {
			sql = strings.Replace(sql, "CREATE TABLE "+table+" (", "CREATE TEMP TABLE "+table+" (", 1)
		}
		if _, err := conn.ExecContext(ctx, sql); err != nil {
			t.Fatal(err)
		}
	}
	s := New(conn)
	if err := s.Create(ctx, "g", []string{"alice"}, 0); err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateInvitation(ctx, "g", "mallory", time.Now().Add(time.Hour)); !errors.Is(err, groups.ErrForbidden) {
		t.Fatal(err)
	}
	if _, err := s.CreateInvitation(ctx, "missing", "alice", time.Now().Add(time.Hour)); !errors.Is(err, groups.ErrNotFound) {
		t.Fatal(err)
	}
	token, err := s.CreateInvitation(ctx, "g", "alice", time.Now().Add(time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	hash := sha256.Sum256([]byte(token))
	var stored []byte
	if err := conn.QueryRowContext(ctx, "SELECT token_hash FROM group_invitations").Scan(&stored); err != nil {
		t.Fatal(err)
	}
	if string(stored) != string(hash[:]) || string(stored) == token {
		t.Fatal("token hash not stored correctly")
	}
	group, err := s.RedeemInvitation(ctx, token, "bob")
	if err != nil || group != "g" {
		t.Fatalf("redeem: %q %v", group, err)
	}
	if _, err := s.Get(ctx, "g", "bob"); err != nil {
		t.Fatal(err)
	}
	if _, err := s.RedeemInvitation(ctx, token, "eve"); !errors.Is(err, groups.ErrInvalid) {
		t.Fatal(err)
	}
	expired, err := s.CreateInvitation(ctx, "g", "alice", time.Now().Add(time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := conn.ExecContext(ctx, "UPDATE group_invitations SET expires_at = now() - interval '1 second' WHERE token_hash = $1", func() []byte { h := sha256.Sum256([]byte(expired)); return h[:] }()); err != nil {
		t.Fatal(err)
	}
	if _, err := s.RedeemInvitation(ctx, expired, "eve"); !errors.Is(err, groups.ErrInvalid) {
		t.Fatal(err)
	}
}
