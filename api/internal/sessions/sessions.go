// Package sessions provides an in-memory session store. Sessions are lost on restart.
package sessions

import (
	"crypto/rand"
	"encoding/base64"
	"errors"
	"sync"
	"time"
)

// ErrInvalid indicates an empty actor or nonpositive session lifetime.
var ErrInvalid = errors.New("invalid actor or session lifetime")

// Actor is the trusted identity carried by a session.
type Actor struct {
	ID   string
	Role string
}

type session struct {
	actor   Actor
	expires time.Time
}

// Store holds sessions in memory. It does not authenticate actors.
type Store struct {
	mu       sync.Mutex
	sessions map[string]session
	now      func() time.Time
}

// New creates a store using the supplied concurrency-safe clock.
func New(now func() time.Time) *Store {
	return &Store{sessions: make(map[string]session), now: now}
}

// Issue creates a session for an already authenticated, trusted actor.
// Callers must never pass an actor identity supplied by an untrusted client.
func (s *Store) Issue(actor string, lifetime time.Duration) (string, error) {
	return s.IssueActor(Actor{ID: actor, Role: "member"}, lifetime)
}

// IssueActor creates a session carrying a trusted actor identity and role.
func (s *Store) IssueActor(actor Actor, lifetime time.Duration) (string, error) {
	if actor.ID == "" || actor.Role == "" || lifetime <= 0 {
		return "", ErrInvalid
	}
	for {
		var raw [32]byte
		if _, err := rand.Read(raw[:]); err != nil {
			return "", err
		}
		token := base64.RawURLEncoding.EncodeToString(raw[:])
		s.mu.Lock()
		now := s.now()
		for key, entry := range s.sessions {
			if !now.Before(entry.expires) {
				delete(s.sessions, key)
			}
		}
		if _, exists := s.sessions[token]; !exists {
			s.sessions[token] = session{actor: actor, expires: now.Add(lifetime)}
			s.mu.Unlock()
			return token, nil
		}
		s.mu.Unlock()
	}
}

// Lookup returns the trusted actor ID only while the session is active.
func (s *Store) Lookup(token string) (string, bool) {
	actor, ok := s.LookupActor(token)
	return actor.ID, ok
}

// LookupActor returns the trusted actor and role only while the session is active.
func (s *Store) LookupActor(token string) (Actor, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	entry, ok := s.sessions[token]
	if !ok {
		return Actor{}, false
	}
	if !s.now().Before(entry.expires) {
		delete(s.sessions, token)
		return Actor{}, false
	}
	return entry.actor, true
}

// Revoke invalidates a token, including an already invalid token.
func (s *Store) Revoke(token string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.sessions, token)
}
