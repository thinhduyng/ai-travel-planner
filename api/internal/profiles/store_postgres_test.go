package profiles

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"os"
	"testing"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/accounts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/database"
)

func TestPostgresProfilePersistsInterests(t *testing.T) {
	dsn := os.Getenv("DATABASE_TEST_URL")
	if dsn == "" {
		t.Skip("set DATABASE_TEST_URL to run PostgreSQL profile persistence test")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	db, err := database.Open(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	if err := database.Migrate(ctx, db, []database.Migration{
		{Name: "001_accounts", SQL: accounts.Migration},
		{Name: "004_account_profiles", SQL: Migration},
	}); err != nil {
		t.Fatal(err)
	}
	var random [16]byte
	if _, err := rand.Read(random[:]); err != nil {
		t.Fatal(err)
	}
	accountID := "profile-test-" + hex.EncodeToString(random[:])
	password := "test-password-" + hex.EncodeToString(random[:])
	if _, err := accounts.New(db).CreateIfMissing(ctx, accountID, password); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := db.ExecContext(context.Background(), `DELETE FROM accounts WHERE id = $1`, accountID); err != nil {
			t.Errorf("delete test account: %v", err)
		}
	})

	store := New(db)
	empty, err := store.Get(ctx, accountID)
	if err != nil {
		t.Fatal(err)
	}
	if empty.ID != accountID || empty.Interests == nil || len(empty.Interests) != 0 {
		t.Fatalf("new profile = %#v, want empty interests", empty)
	}
	if _, err := store.ReplaceInterests(ctx, accountID, []string{" museums ", "food"}); err != nil {
		t.Fatal(err)
	}
	reloaded, err := New(db).Get(ctx, accountID)
	if err != nil {
		t.Fatal(err)
	}
	if reloaded.ID != accountID || len(reloaded.Interests) != 2 || reloaded.Interests[0] != "museums" || reloaded.Interests[1] != "food" {
		t.Fatalf("reloaded profile = %#v", reloaded)
	}
}
