package sessions

import (
	"encoding/base64"
	"strings"
	"sync"
	"testing"
	"time"
)

func TestIssueAndLookup(t *testing.T) {
	now := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	s := New(func() time.Time { return now })
	first, err := s.Issue("trusted-actor", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	second, err := s.Issue("trusted-actor", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	decoded, err := base64.RawURLEncoding.DecodeString(first)
	if err != nil || len(decoded) < 32 || first == second || strings.Contains(first, "trusted-actor") {
		t.Fatal("tokens must be distinct, opaque and have at least 256 bits")
	}
	if actor, ok := s.Lookup(first); !ok || actor != "trusted-actor" {
		t.Fatalf("lookup = %q, %v", actor, ok)
	}
	for _, token := range []string{"", "malformed!", base64.RawURLEncoding.EncodeToString(make([]byte, 32))} {
		if actor, ok := s.Lookup(token); ok || actor != "" {
			t.Errorf("accepted invalid token %q", token)
		}
	}
	if _, err := s.Issue("", time.Hour); err == nil {
		t.Error("accepted empty actor")
	}
	if _, err := s.Issue("trusted-actor", 0); err == nil {
		t.Error("accepted nonpositive lifetime")
	}
}

func TestExpiryAndRevocation(t *testing.T) {
	now := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	s := New(func() time.Time { return now })
	token, err := s.Issue("actor", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	now = now.Add(time.Hour - time.Nanosecond)
	if _, ok := s.Lookup(token); !ok {
		t.Fatal("expired too early")
	}
	now = now.Add(time.Nanosecond)
	if _, ok := s.Lookup(token); ok {
		t.Fatal("accepted expired token")
	}
	token, err = s.Issue("actor", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	s.Revoke(token)
	if _, ok := s.Lookup(token); ok {
		t.Fatal("accepted revoked token")
	}
	s.Revoke("missing")
}

func TestIssueRemovesExpiredSessions(t *testing.T) {
	now := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	s := New(func() time.Time { return now })
	expired, err := s.Issue("expired", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	active, err := s.Issue("active", 2*time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	now = now.Add(time.Hour)
	issued, err := s.Issue("new", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := s.sessions[expired]; ok {
		t.Error("issuance retained an expired session")
	}
	for token, actor := range map[string]string{active: "active", issued: "new"} {
		if got, ok := s.Lookup(token); !ok || got != actor {
			t.Errorf("lookup = %q, %v; want %q, true", got, ok, actor)
		}
	}
}

func TestConcurrentLookupAndRevoke(t *testing.T) {
	s := New(time.Now)
	token, err := s.Issue("actor", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	var wg sync.WaitGroup
	for i := 0; i < 100; i++ {
		wg.Add(2)
		go func() {
			defer wg.Done()
			if actor, ok := s.Lookup(token); ok && actor != "actor" {
				t.Errorf("lookup returned unexpected actor %q", actor)
			}
		}()
		go func() {
			defer wg.Done()
			s.Revoke(token)
		}()
	}
	wg.Wait()
	if _, ok := s.Lookup(token); ok {
		t.Error("accepted revoked token")
	}
}

func TestConcurrentSessions(t *testing.T) {
	s := New(time.Now)
	var wg sync.WaitGroup
	for i := 0; i < 100; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			token, err := s.Issue("actor", time.Hour)
			if err != nil {
				t.Error(err)
				return
			}
			if actor, ok := s.Lookup(token); !ok || actor != "actor" {
				t.Error("lookup failed")
			}
			s.Revoke(token)
			if _, ok := s.Lookup(token); ok {
				t.Error("revocation failed")
			}
		}()
	}
	wg.Wait()
}
