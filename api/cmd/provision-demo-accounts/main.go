// Command provision-demo-accounts creates or preserves four demo accounts.
package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"os"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/accounts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/companions"
	"github.com/thinhduyng/ai-travel-planner/api/internal/database"
	"github.com/thinhduyng/ai-travel-planner/api/internal/placeactivity"
	"github.com/thinhduyng/ai-travel-planner/api/internal/posts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/problemreports"
)

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}

func run() error {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		return errors.New("DATABASE_URL is required")
	}
	credentials, err := accounts.DecodeDemoCredentials(os.Stdin)
	if err != nil {
		return errors.New("invalid input: provide exactly four unique account IDs and distinct passwords of at least 12 characters as JSON")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	db, err := database.Open(ctx, dsn)
	if err != nil {
		return fmt.Errorf("open database: %w", err)
	}
	defer func() { _ = db.Close() }()

	if err := database.Migrate(ctx, db, []database.Migration{{Name: "001_accounts", SQL: accounts.Migration}, {Name: "005_account_roles", SQL: accounts.RolesMigration}, {Name: "006_place_activity", SQL: placeactivity.Migration}, {Name: "007_problem_reports", SQL: problemreports.Migration}, {Name: "008_posts", SQL: posts.Migration}, {Name: "009_post_interactions", SQL: posts.InteractionsMigration}, {Name: "010_companions", SQL: companions.Migration}}); err != nil {
		return fmt.Errorf("apply account schema: %w", err)
	}
	created, err := accounts.ProvisionDemoAccounts(ctx, accounts.New(db), credentials)
	if err != nil {
		return fmt.Errorf("provision demo accounts: %w", err)
	}
	if _, err := fmt.Fprintf(os.Stdout, "created %d demo accounts; existing accounts unchanged\n", created); err != nil {
		return errors.New("write provisioning result failed")
	}
	return nil
}
