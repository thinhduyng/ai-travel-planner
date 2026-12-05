package authhttp

import (
	"crypto/sha256"
	"net"
	"sync"
	"time"
)

const (
	defaultLoginLimit      = 5
	defaultLoginWindow     = 15 * time.Minute
	maxLoginLimiterEntries = 4096
	maxClientLoginEntries  = 16
)

type loginLimitResult struct {
	Allowed    bool
	RetryAfter time.Duration
}

type loginAttempt struct {
	client   [32]byte
	started  time.Time
	attempts int
}

type loginLimiter struct {
	mu         sync.Mutex
	limit      int
	window     time.Duration
	maxEntries int
	now        func() time.Time
	entries    map[[32]byte]loginAttempt
}

func newLoginLimiter(limit int, window time.Duration, now func() time.Time, maxEntries int) *loginLimiter {
	return &loginLimiter{
		limit:      limit,
		window:     window,
		maxEntries: maxEntries,
		now:        now,
		entries:    make(map[[32]byte]loginAttempt),
	}
}

func loginKey(remoteAddr, accountID string) [32]byte {
	client := remoteAddr
	if host, _, err := net.SplitHostPort(remoteAddr); err == nil {
		client = host
	}
	if ip := net.ParseIP(client); ip != nil {
		client = ip.String()
	}
	return sha256.Sum256([]byte(client + "\x00" + accountID))
}

func (l *loginLimiter) Allow(remoteAddr, accountID string) loginLimitResult {
	now := l.now()
	key := loginKey(remoteAddr, accountID)
	client := loginKey(remoteAddr, "")

	l.mu.Lock()
	defer l.mu.Unlock()

	for existingKey, attempt := range l.entries {
		if !now.Before(attempt.started.Add(l.window)) {
			delete(l.entries, existingKey)
		}
	}
	if attempt, ok := l.entries[key]; ok {
		retryAfter := attempt.started.Add(l.window).Sub(now)
		if attempt.attempts >= l.limit {
			return loginLimitResult{RetryAfter: retryAfter}
		}
		attempt.attempts++
		l.entries[key] = attempt
		return loginLimitResult{Allowed: true}
	}
	// Reserve shared capacity for other clients when one rotates account IDs.
	clientEntries := 0
	clientRetry := l.window
	for _, attempt := range l.entries {
		if attempt.client == client {
			clientEntries++
			if remaining := attempt.started.Add(l.window).Sub(now); remaining < clientRetry {
				clientRetry = remaining
			}
		}
	}
	if clientEntries >= maxClientLoginEntries {
		return loginLimitResult{RetryAfter: clientRetry}
	}
	if len(l.entries) >= l.maxEntries {
		retryAfter := l.window
		for _, attempt := range l.entries {
			untilExpiry := attempt.started.Add(l.window).Sub(now)
			if untilExpiry < retryAfter {
				retryAfter = untilExpiry
			}
		}
		if retryAfter < time.Second {
			retryAfter = time.Second
		}
		return loginLimitResult{RetryAfter: retryAfter}
	}
	l.entries[key] = loginAttempt{client: client, started: now, attempts: 1}
	return loginLimitResult{Allowed: true}
}

func (l *loginLimiter) Reset(remoteAddr, accountID string) {
	key := loginKey(remoteAddr, accountID)
	l.mu.Lock()
	delete(l.entries, key)
	l.mu.Unlock()
}
