package accounts

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"

	"github.com/thinhduyng/ai-travel-planner/api/internal/database"
)

func TestPasswordHash(t *testing.T) {
	password := "a sufficiently long password"
	first, err := hashPassword(password)
	if err != nil {
		t.Fatal(err)
	}
	second, err := hashPassword(password)
	if err != nil {
		t.Fatal(err)
	}
	if first == second || strings.Contains(first, password) {
		t.Fatal("hashes must be salted and not contain plaintext")
	}
	if !verifyPassword(first, password) || verifyPassword(first, "wrong password") {
		t.Fatal("password verification failed")
	}
	for _, bad := range []string{"", "v2$600000$abc$abc", "v1$999999999$abc$abc", first + "$extra"} {
		if verifyPassword(bad, password) {
			t.Errorf("accepted malformed hash %q", bad)
		}
	}
}

func TestBounds(t *testing.T) {
	for _, id := range []string{"", strings.Repeat("a", 256), "has space", "a\x00b"} {
		if validID(id) {
			t.Errorf("accepted identifier %q", id)
		}
	}
	if !validID("user-123@example.test") {
		t.Fatal("rejected valid identifier")
	}
	for _, password := range []string{"short", strings.Repeat("a", 1025)} {
		if validPassword(password) {
			t.Fatal("accepted invalid password length")
		}
	}
	if !validPassword(strings.Repeat("a", 12)) || !validPassword(strings.Repeat("a", 1024)) {
		t.Fatal("rejected boundary password")
	}
}

func TestLiveAccounts(t *testing.T) {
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
	// A temporary schema avoids changing shared database data.
	conn, err := db.Conn(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = conn.Close() }()
	migration, err := os.ReadFile("001_accounts.sql")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(migration), "CREATE TABLE accounts") {
		t.Fatal("migration does not contain expected table creation")
	}
	if _, err = conn.ExecContext(ctx, strings.Replace(string(migration), "CREATE TABLE accounts", "CREATE TEMP TABLE accounts", 1)); err != nil {
		t.Fatal(err)
	}
	store := New(conn)
	password := "correct horse battery staple"
	var verifiedHashes []string
	store.verify = func(hash, password string) bool {
		verifiedHashes = append(verifiedHashes, hash)
		return verifyPassword(hash, password)
	}
	t.Cleanup(func() { store.verify = verifyPassword })
	t.Run("unknown account performs comparable verification", func(t *testing.T) {
		verifiedHashes = nil
		_, err := store.Verify(ctx, "missing", password)
		if !errors.Is(err, ErrInvalidCredentials) {
			t.Fatalf("Verify error = %v", err)
		}
		if len(verifiedHashes) != 1 {
			t.Fatalf("unknown account verification calls = %d, want 1", len(verifiedHashes))
		}
		parts := strings.Split(verifiedHashes[0], "$")
		if len(parts) != 4 || parts[0] != "v1" || parts[1] != "600000" || !verifyPassword(verifiedHashes[0], "dummy password") {
			t.Fatal("dummy hash must be a valid current-cost password hash")
		}
	})
	if err := store.Create(ctx, "test-user", password); err != nil {
		t.Fatal(err)
	}
	if err := store.Create(ctx, "test-user", password); err == nil {
		t.Fatal("accepted duplicate account")
	}
	t.Run("demo provisioning is repeatable without resetting passwords", func(t *testing.T) {
		const demoPassword = "first demo password"
		created, err := store.CreateIfMissing(ctx, "demo-provision-test", demoPassword)
		if err != nil || !created {
			t.Fatalf("first provision = %t, %v", created, err)
		}
		created, err = store.CreateIfMissing(ctx, "demo-provision-test", "replacement demo password")
		if err != nil || created {
			t.Fatalf("second provision = %t, %v; want existing account unchanged", created, err)
		}
		if _, err := store.Verify(ctx, "demo-provision-test", demoPassword); err != nil {
			t.Fatalf("existing password was not preserved: %v", err)
		}
		if _, err := store.Verify(ctx, "demo-provision-test", "replacement demo password"); !errors.Is(err, ErrInvalidCredentials) {
			t.Fatalf("replacement password unexpectedly accepted: %v", err)
		}
	})
	id, err := store.Verify(ctx, "test-user", password)
	if err != nil || id != "test-user" {
		t.Fatalf("verify = %q, %v", id, err)
	}
	for _, pair := range [][2]string{{"test-user", "wrong password"}, {"missing", password}, {"", password}, {"test-user", strings.Repeat("x", 1025)}} {
		id, err := store.Verify(ctx, pair[0], pair[1])
		if id != "" || !errors.Is(err, ErrInvalidCredentials) {
			t.Errorf("invalid credentials: %q, %v", id, err)
		}
	}
}
