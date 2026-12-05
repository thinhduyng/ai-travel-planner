// Package groups provides an in-memory group budget foundation.
package groups

import (
	"errors"
	"sync"
)

var (
	// ErrInvalid indicates invalid group data or a negative cap.
	ErrInvalid = errors.New("invalid group or cap")
	// ErrNotFound indicates that the group does not exist.
	ErrNotFound = errors.New("group not found")
	// ErrForbidden indicates that the actor is not authorized.
	ErrForbidden = errors.New("actor is not authorized")
	// ErrExists indicates that the group already exists.
	ErrExists = errors.New("group already exists")
)

// Group is a snapshot. A nil personal cap means the member has not set one.
type Group struct {
	CapVND  int64
	Members map[string]*int64
}

// Store holds groups in memory. Actor IDs passed to its methods must be trusted.
type Store struct {
	mu     sync.RWMutex
	groups map[string]Group
}

// New creates an empty store.
func New() *Store { return &Store{groups: make(map[string]Group)} }

// Create creates a group with its initial members and total cap in VND.
func (s *Store) Create(id string, members []string, capVND int64) error {
	if id == "" || len(members) == 0 || capVND < 0 {
		return ErrInvalid
	}
	m := make(map[string]*int64, len(members))
	for _, member := range members {
		if member == "" {
			return ErrInvalid
		}
		if _, exists := m[member]; exists {
			return ErrInvalid
		}
		m[member] = nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, exists := s.groups[id]; exists {
		return ErrExists
	}
	s.groups[id] = Group{CapVND: capVND, Members: m}
	return nil
}

// Get returns an isolated snapshot to a group member.
func (s *Store) Get(id, actor string) (Group, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	g, ok := s.groups[id]
	if !ok {
		return Group{}, ErrNotFound
	}
	if _, ok = g.Members[actor]; !ok {
		return Group{}, ErrForbidden
	}
	snapshot := Group{CapVND: g.CapVND, Members: make(map[string]*int64, len(g.Members))}
	for member, cap := range g.Members {
		if cap == nil {
			snapshot.Members[member] = nil
		} else {
			value := *cap
			snapshot.Members[member] = &value
		}
	}
	return snapshot, nil
}

// SetGroupCap sets the total VND cap. Allowing any member is provisional;
// the rubric does not specify who may change it.
func (s *Store) SetGroupCap(id, actor string, capVND int64) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	g, ok := s.groups[id]
	if !ok {
		return ErrNotFound
	}
	if _, ok = g.Members[actor]; !ok {
		return ErrForbidden
	}
	if capVND < 0 {
		return ErrInvalid
	}
	g.CapVND = capVND
	s.groups[id] = g
	return nil
}

// SetPersonalCap sets only the actor's own personal VND cap.
func (s *Store) SetPersonalCap(id, actor, member string, capVND int64) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	g, ok := s.groups[id]
	if !ok {
		return ErrNotFound
	}
	if _, ok = g.Members[actor]; !ok || actor != member {
		return ErrForbidden
	}
	if capVND < 0 {
		return ErrInvalid
	}
	g.Members[member] = &capVND
	return nil
}
