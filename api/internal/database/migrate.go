package database

import (
	"context"
	"database/sql"
	"fmt"
)

// Migration identifies an immutable schema step.
type Migration struct{ Name, SQL string }

// Beginner supports transactions on a database or isolated test connection.
type Beginner interface {
	BeginTx(context.Context, *sql.TxOptions) (*sql.Tx, error)
}

// Migrate applies schema steps once under a transaction-scoped startup lock.
func Migrate(ctx context.Context, db Beginner, steps []Migration) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin schema migration: %w", err)
	}
	defer func() { _ = tx.Rollback() }()
	if _, err = tx.ExecContext(ctx, `SELECT pg_advisory_xact_lock(13114003); CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)`); err != nil {
		return fmt.Errorf("initialize schema migrations: %w", err)
	}
	for _, step := range steps {
		var exists bool
		if err = tx.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM schema_migrations WHERE name=$1)`, step.Name).Scan(&exists); err != nil {
			return err
		}
		if exists {
			continue
		}
		if _, err = tx.ExecContext(ctx, step.SQL); err != nil {
			return fmt.Errorf("apply migration %s: %w", step.Name, err)
		}
		if _, err = tx.ExecContext(ctx, `INSERT INTO schema_migrations(name) VALUES($1)`, step.Name); err != nil {
			return err
		}
	}
	return tx.Commit()
}
