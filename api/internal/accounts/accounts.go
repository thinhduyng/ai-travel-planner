// Package accounts provides PostgreSQL-backed credential provisioning and verification.
package accounts

import (
	"context"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/base64"
	"errors"
	"fmt"
	"strconv"
	"strings"
)

var (
	// ErrInvalidCredentials does not distinguish unknown accounts from wrong passwords.
	ErrInvalidCredentials = errors.New("invalid credentials")
	// ErrInvalidInput indicates invalid provisioning input.
	ErrInvalidInput = errors.New("invalid account input")
)

// Role is the authorization role attached to an account.
type Role string

const (
	// RoleMember is the default authenticated user role.
	RoleMember Role = "member"
	// RoleBusiness is the promotional-account role.
	RoleBusiness Role = "business"
	// RoleAdmin is the moderation and operator role.
	RoleAdmin Role = "admin"
)

func validRole(role Role) bool {
	return role == RoleMember || role == RoleBusiness || role == RoleAdmin
}

const iterations = 600000

// DB is implemented by *sql.DB and *sql.Conn.
type DB interface {
	ExecContext(context.Context, string, ...any) (sql.Result, error)
	QueryRowContext(context.Context, string, ...any) *sql.Row
}

// Store provisions and verifies accounts in PostgreSQL.
type Store struct {
	db     DB
	verify func(string, string) bool
}

// New creates an account store. The caller owns the database connection.
func New(db DB) *Store { return &Store{db: db, verify: verifyPassword} }

func validID(id string) bool {
	if len(id) == 0 || len(id) > 255 {
		return false
	}
	for _, c := range id {
		if (c < 'a' || c > 'z') && (c < 'A' || c > 'Z') && (c < '0' || c > '9') && !strings.ContainsRune("@._-", c) {
			return false
		}
	}
	return true
}

func validPassword(password string) bool { return len(password) >= 12 && len(password) <= 1024 }

func hashPassword(password string) (string, error) {
	var salt [16]byte
	if _, err := rand.Read(salt[:]); err != nil {
		return "", err
	}
	key, err := pbkdf2.Key(sha256.New, password, salt[:], iterations, 32)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("v1$%d$%s$%s", iterations, base64.RawStdEncoding.EncodeToString(salt[:]), base64.RawStdEncoding.EncodeToString(key)), nil
}

func verifyPassword(encoded, password string) bool {
	if len(encoded) > 128 || len(password) > 1024 {
		return false
	}
	parts := strings.Split(encoded, "$")
	if len(parts) != 4 || parts[0] != "v1" {
		return false
	}
	count, err := strconv.Atoi(parts[1])
	if err != nil || count < 600000 || count > 1000000 {
		return false
	}
	salt, err := base64.RawStdEncoding.DecodeString(parts[2])
	if err != nil || len(salt) != 16 {
		return false
	}
	want, err := base64.RawStdEncoding.DecodeString(parts[3])
	if err != nil || len(want) != 32 {
		return false
	}
	got, err := pbkdf2.Key(sha256.New, password, salt, count, len(want))
	return err == nil && subtle.ConstantTimeCompare(got, want) == 1
}

// Create provisions a member account; it is not an end-user registration API.
func (s *Store) Create(ctx context.Context, id, password string) error {
	if !validID(id) || !validPassword(password) {
		return ErrInvalidInput
	}
	hash, err := hashPassword(password)
	if err != nil {
		return err
	}
	_, err = s.db.ExecContext(ctx, "INSERT INTO accounts (id, password_hash) VALUES ($1, $2)", id, hash)
	return err
}

// CreateWithRole provisions an account with an explicit role.
func (s *Store) CreateWithRole(ctx context.Context, id, password string, role Role) error {
	if !validID(id) || !validPassword(password) || !validRole(role) {
		return ErrInvalidInput
	}
	hash, err := hashPassword(password)
	if err != nil {
		return err
	}
	_, err = s.db.ExecContext(ctx, "INSERT INTO accounts (id, password_hash, role) VALUES ($1, $2, $3)", id, hash, role)
	return err
}

// CreateIfMissing provisions a member account without replacing an existing password.
func (s *Store) CreateIfMissing(ctx context.Context, id, password string) (bool, error) {
	if !validID(id) || !validPassword(password) {
		return false, ErrInvalidInput
	}
	hash, err := hashPassword(password)
	if err != nil {
		return false, err
	}
	result, err := s.db.ExecContext(ctx, "INSERT INTO accounts (id, password_hash) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING", id, hash)
	if err != nil {
		return false, err
	}
	rows, err := result.RowsAffected()
	if err != nil {
		return false, err
	}
	if rows > 1 {
		return false, errors.New("account provisioning affected multiple rows")
	}
	return rows == 1, nil
}

// CreateIfMissingWithRole provisions an account without replacing existing credentials or roles.
func (s *Store) CreateIfMissingWithRole(ctx context.Context, id, password string, role Role) (bool, error) {
	if !validID(id) || !validPassword(password) || !validRole(role) {
		return false, ErrInvalidInput
	}
	hash, err := hashPassword(password)
	if err != nil {
		return false, err
	}
	result, err := s.db.ExecContext(ctx, "INSERT INTO accounts (id, password_hash, role) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING", id, hash, role)
	if err != nil {
		return false, err
	}
	rows, err := result.RowsAffected()
	if err != nil {
		return false, err
	}
	if rows > 1 {
		return false, errors.New("account provisioning affected multiple rows")
	}
	return rows == 1, nil
}

// Identity is the trusted account identity returned after credential verification.
type Identity struct {
	ID   string
	Role Role
}

// Verify returns the trusted account ID on success and generic errors for invalid credentials.
func (s *Store) Verify(ctx context.Context, id, password string) (string, error) {
	if !validID(id) || !validPassword(password) {
		return "", ErrInvalidCredentials
	}
	var hash string
	err := s.db.QueryRowContext(ctx, "SELECT password_hash FROM accounts WHERE id = $1", id).Scan(&hash)
	if errors.Is(err, sql.ErrNoRows) {
		s.verify("v1$600000$AAAAAAAAAAAAAAAAAAAAAA$Lq0sS11mIYb0qY3GAjJr0XXQ6I+UsljjWbyvYN54QsQ", password)
		return "", ErrInvalidCredentials
	}
	if err != nil {
		return "", err
	}
	if !s.verify(hash, password) {
		return "", ErrInvalidCredentials
	}
	return id, nil
}

// VerifyActor returns the trusted account identity and role on successful verification.
func (s *Store) VerifyActor(ctx context.Context, id, password string) (Identity, error) {
	if !validID(id) || !validPassword(password) {
		return Identity{}, ErrInvalidCredentials
	}
	var hash string
	var role Role
	err := s.db.QueryRowContext(ctx, "SELECT password_hash, role FROM accounts WHERE id = $1", id).Scan(&hash, &role)
	if errors.Is(err, sql.ErrNoRows) {
		s.verify("v1$600000$AAAAAAAAAAAAAAAAAAAAAA$Lq0sS11mIYb0qY3GAjJr0XXQ6I+UsljjWbyvYN54QsQ", password)
		return Identity{}, ErrInvalidCredentials
	}
	if err != nil {
		return Identity{}, err
	}
	if !s.verify(hash, password) || !validRole(role) {
		return Identity{}, ErrInvalidCredentials
	}
	return Identity{ID: id, Role: role}, nil
}
