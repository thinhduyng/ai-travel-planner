package database

import (
	"context"
	"errors"
	"net/url"
	"os"
	"testing"
)

func TestOpenRejectsInvalidConfiguration(t *testing.T) {
	for _, dsn := range []string{"", "   ", "://invalid"} {
		t.Run(dsn, func(t *testing.T) {
			db, err := Open(context.Background(), dsn)
			if db != nil {
				_ = db.Close()
				t.Fatal("expected no database")
			}
			if err == nil {
				t.Fatal("expected configuration error")
			}
		})
	}
}

func TestOpenLivePostgres(t *testing.T) {
	dsn := os.Getenv("DATABASE_TEST_URL")
	if dsn == "" {
		t.Skip("DATABASE_TEST_URL is not set")
	}

	db, err := Open(context.Background(), dsn)
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	defer func() { _ = db.Close() }()

	var result int
	if err := db.QueryRowContext(context.Background(), "SELECT 1").Scan(&result); err != nil || result != 1 {
		t.Fatalf("SELECT 1: result %d, error %v", result, err)
	}

	badURL, err := url.Parse(dsn)
	if err != nil || badURL.User == nil {
		t.Fatal("DATABASE_TEST_URL must be a PostgreSQL URL with a user")
	}
	badURL.User = url.UserPassword(badURL.User.Username(), "incorrect-test-password")
	badDB, err := Open(context.Background(), badURL.String())
	if badDB != nil {
		_ = badDB.Close()
		t.Fatal("expected failed login")
	}
	if err == nil || err.Error() != "database connection failed" {
		t.Fatalf("expected sanitized connection error, got %v", err)
	}
}

func TestOpenHonorsCanceledContext(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	db, err := Open(ctx, "postgres://user:password@127.0.0.1:1/dbname")
	if db != nil {
		_ = db.Close()
		t.Fatal("expected no database")
	}
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("got error %v, want context canceled", err)
	}
}
