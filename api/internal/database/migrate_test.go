package database

import (
	"context"
	"os"
	"testing"
)

func TestMigratePostgres(t *testing.T) {
	dsn := os.Getenv("DATABASE_TEST_URL")
	if dsn == "" {
		t.Skip("DATABASE_TEST_URL is not set")
	}
	db, err := Open(context.Background(), dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = db.Close() }()
	conn, err := db.Conn(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = conn.Close() }()
	if _, err = conn.ExecContext(context.Background(), `CREATE TEMP TABLE schema_migrations (name text PRIMARY KEY); CREATE TEMP TABLE migration_probe (id int)`); err != nil {
		t.Fatal(err)
	}
	steps := []Migration{{Name: "probe", SQL: `INSERT INTO migration_probe VALUES (1)`}}
	for i := 0; i < 2; i++ {
		if err := Migrate(context.Background(), conn, steps); err != nil {
			t.Fatal(err)
		}
	}
	var count int
	if err := conn.QueryRowContext(context.Background(), `SELECT count(*) FROM migration_probe`).Scan(&count); err != nil || count != 1 {
		t.Fatalf("migration replay: count=%d err=%v", count, err)
	}
}
