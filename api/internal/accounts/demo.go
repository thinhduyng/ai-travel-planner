package accounts

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
)

const (
	demoAccountCount  = 4
	maxDemoInputBytes = 16 * 1024
)

// DemoCredential is one operator-supplied demonstration account credential.
type DemoCredential struct {
	ID       string `json:"id"`
	Password string `json:"password"`
	Role     Role   `json:"role"`
}

// DecodeDemoCredentials reads exactly four unique account credentials from JSON.
func DecodeDemoCredentials(r io.Reader) ([]DemoCredential, error) {
	if r == nil {
		return nil, ErrInvalidInput
	}
	data, err := io.ReadAll(io.LimitReader(r, maxDemoInputBytes+1))
	if err != nil || len(data) > maxDemoInputBytes {
		return nil, ErrInvalidInput
	}
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	var credentials []DemoCredential
	if err := decoder.Decode(&credentials); err != nil {
		return nil, ErrInvalidInput
	}
	if err := decoder.Decode(new(any)); !errors.Is(err, io.EOF) {
		return nil, ErrInvalidInput
	}
	if err := validateDemoCredentials(credentials); err != nil {
		return nil, err
	}
	return credentials, nil
}

func validateDemoCredentials(credentials []DemoCredential) error {
	if len(credentials) != demoAccountCount {
		return ErrInvalidInput
	}
	seen := make(map[string]struct{}, len(credentials))
	seenPasswords := make(map[string]struct{}, len(credentials))
	for i := range credentials {
		if credentials[i].Role == "" {
			credentials[i].Role = RoleMember
		}
		credential := credentials[i]
		if !validID(credential.ID) || !validPassword(credential.Password) || !validRole(credential.Role) {
			return ErrInvalidInput
		}
		if _, exists := seen[credential.ID]; exists {
			return ErrInvalidInput
		}
		if _, exists := seenPasswords[credential.Password]; exists {
			return ErrInvalidInput
		}
		seen[credential.ID] = struct{}{}
		seenPasswords[credential.Password] = struct{}{}
	}
	return nil
}

// ProvisionDemoAccounts creates missing accounts and leaves existing credentials unchanged.
func ProvisionDemoAccounts(ctx context.Context, store *Store, credentials []DemoCredential) (int, error) {
	if store == nil {
		return 0, ErrInvalidInput
	}
	if err := validateDemoCredentials(credentials); err != nil {
		return 0, err
	}
	created := 0
	for _, credential := range credentials {
		var added bool
		var err error
		if credential.Role == RoleMember {
			added, err = store.CreateIfMissing(ctx, credential.ID, credential.Password)
		} else {
			added, err = store.CreateIfMissingWithRole(ctx, credential.ID, credential.Password, credential.Role)
		}
		if err != nil {
			return created, err
		}
		if added {
			created++
		}
	}
	return created, nil
}
