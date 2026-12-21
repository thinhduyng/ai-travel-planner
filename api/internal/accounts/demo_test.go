package accounts

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
	"testing"
)

type result int64

func (r result) LastInsertId() (int64, error) { return 0, errors.New("unsupported") }
func (r result) RowsAffected() (int64, error) { return int64(r), nil }

type provisioningDB struct {
	rows   []int64
	calls  int
	query  string
	values [][]any
	errs   map[int]error
}

func (db *provisioningDB) ExecContext(_ context.Context, query string, args ...any) (sql.Result, error) {
	db.query = query
	db.values = append(db.values, append([]any(nil), args...))
	if err := db.errs[db.calls]; err != nil {
		db.calls++
		return nil, err
	}
	rows := db.rows[db.calls]
	db.calls++
	return result(rows), nil
}

func (*provisioningDB) QueryRowContext(context.Context, string, ...any) *sql.Row { return nil }

func demoCredentials() []DemoCredential {
	return []DemoCredential{
		{ID: "demo-1", Password: "demo-password-one"},
		{ID: "demo-2", Password: "demo-password-two"},
		{ID: "demo-3", Password: "demo-password-three"},
		{ID: "demo-4", Password: "demo-password-four"},
	}
}

func TestDecodeDemoCredentialsRequiresFourDistinctValidAccounts(t *testing.T) {
	valid, err := json.Marshal(demoCredentials())
	if err != nil {
		t.Fatal(err)
	}
	decoded, err := DecodeDemoCredentials(strings.NewReader(string(valid)))
	if err != nil || len(decoded) != 4 {
		t.Fatalf("DecodeDemoCredentials() = %d, %v", len(decoded), err)
	}

	tooFew, _ := json.Marshal(demoCredentials()[:3])
	tooMany, _ := json.Marshal(append(demoCredentials(), DemoCredential{ID: "demo-5", Password: "demo-password-five"}))
	duplicate := demoCredentials()
	duplicate[3].ID = duplicate[0].ID
	duplicateJSON, _ := json.Marshal(duplicate)
	duplicatePassword := demoCredentials()
	duplicatePassword[3].Password = duplicatePassword[0].Password
	duplicatePasswordJSON, _ := json.Marshal(duplicatePassword)
	shortPassword := demoCredentials()
	shortPassword[2].Password = "short"
	shortPasswordJSON, _ := json.Marshal(shortPassword)
	for name, input := range map[string]string{
		"too few":            string(tooFew),
		"too many":           string(tooMany),
		"duplicate id":       string(duplicateJSON),
		"duplicate password": string(duplicatePasswordJSON),
		"short password":     string(shortPasswordJSON),
		"unknown property":   strings.Replace(string(valid), `"id":"demo-1"`, `"id":"demo-1","actor":"admin"`, 1),
		"trailing JSON":      string(valid) + `{}`,
		"oversized":          strings.Repeat("x", maxDemoInputBytes+1),
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := DecodeDemoCredentials(strings.NewReader(input)); err == nil {
				t.Fatal("expected invalid provisioning input to be rejected")
			}
		})
	}
}

func TestProvisionDemoAccountsCreatesOnlyMissingAccounts(t *testing.T) {
	db := &provisioningDB{rows: []int64{1, 0, 1, 1}}
	store := New(db)

	created, err := ProvisionDemoAccounts(context.Background(), store, demoCredentials())
	if err != nil {
		t.Fatal(err)
	}
	if created != 3 || db.calls != 4 {
		t.Fatalf("created = %d, calls = %d; want 3 and 4", created, db.calls)
	}
	if !strings.Contains(db.query, "ON CONFLICT (id) DO NOTHING") || strings.Contains(strings.ToUpper(db.query), "DO UPDATE") {
		t.Fatalf("provision query can overwrite credentials: %q", db.query)
	}
	for i, args := range db.values {
		if len(args) != 2 || args[0] != demoCredentials()[i].ID {
			t.Fatalf("provision args[%d] = %#v", i, args)
		}
		hash, ok := args[1].(string)
		if !ok || hash == demoCredentials()[i].Password || !verifyPassword(hash, demoCredentials()[i].Password) {
			t.Fatalf("account %d was not passed a valid password hash", i)
		}
	}
}

func TestProvisionDemoAccountsValidatesAllAccountsBeforeWriting(t *testing.T) {
	credentials := demoCredentials()
	credentials[3].ID = credentials[0].ID
	db := &provisioningDB{}

	if _, err := ProvisionDemoAccounts(context.Background(), New(db), credentials); err == nil {
		t.Fatal("duplicate account IDs were accepted")
	}
	if db.calls != 0 {
		t.Fatalf("database writes = %d, want 0", db.calls)
	}
}

func TestProvisionDemoAccountsCanRetryAfterPartialFailure(t *testing.T) {
	credentials := demoCredentials()
	db := &provisioningDB{
		rows: []int64{1, 0, 1, 1},
		errs: map[int]error{1: errors.New("temporary database failure")},
	}
	store := New(db)
	created, err := ProvisionDemoAccounts(context.Background(), store, credentials)
	if err == nil || created != 1 {
		t.Fatalf("first provision = %d, %v; want one created and an error", created, err)
	}

	db.calls = 0
	db.rows = []int64{0, 1, 1, 1}
	db.errs = nil
	created, err = ProvisionDemoAccounts(context.Background(), store, credentials)
	if err != nil || created != 3 {
		t.Fatalf("retry provision = %d, %v; want three created", created, err)
	}
}
