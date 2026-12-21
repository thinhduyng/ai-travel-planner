package authhttp

import (
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/sessions"
)

func TestLoginRateLimitAndWindowExpiry(t *testing.T) {
	now := time.Unix(100, 0)
	h, err := New(verifier{}, sessions.New(func() time.Time { return now }), "https://example.com", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	h.limiter = newLoginLimiter(2, time.Minute, func() time.Time { return now }, 32)

	login := func(remoteAddr, body string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(http.MethodPost, "https://example.com/v1/sessions", strings.NewReader(body))
		r.RemoteAddr = remoteAddr
		r.Header.Set("Origin", "https://example.com")
		w := httptest.NewRecorder()
		h.Login(w, r)
		return w
	}
	wrong := `{"id":"alice","password":"wrong password"}`
	if got := login("203.0.113.1:41001", wrong).Code; got != http.StatusUnauthorized {
		t.Fatalf("first invalid login = %d", got)
	}
	if got := login("203.0.113.1:41002", wrong).Code; got != http.StatusUnauthorized {
		t.Fatalf("second invalid login = %d", got)
	}
	blocked := login("203.0.113.1:41003", wrong)
	if blocked.Code != http.StatusTooManyRequests {
		t.Fatalf("third invalid login = %d, want 429", blocked.Code)
	}
	if retry, err := strconv.Atoi(blocked.Header().Get("Retry-After")); err != nil || retry < 1 {
		t.Fatalf("Retry-After = %q", blocked.Header().Get("Retry-After"))
	}

	now = now.Add(time.Minute)
	if got := login("203.0.113.1:41004", wrong).Code; got != http.StatusUnauthorized {
		t.Fatalf("login after window = %d, want 401", got)
	}
}

func TestLoginUsesFiveAttemptDefault(t *testing.T) {
	h, err := New(verifier{}, sessions.New(time.Now), "https://example.com", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	login := func() int {
		r := httptest.NewRequest(http.MethodPost, "https://example.com/v1/sessions", strings.NewReader(`{"id":"alice","password":"wrong password"}`))
		r.RemoteAddr = "203.0.113.5:40000"
		r.Header.Set("Origin", "https://example.com")
		r.Header.Set("X-Forwarded-For", "198.51.100.23")
		w := httptest.NewRecorder()
		h.Login(w, r)
		return w.Code
	}
	for i := 0; i < 5; i++ {
		if got := login(); got != http.StatusUnauthorized {
			t.Fatalf("invalid login %d = %d, want 401", i+1, got)
		}
	}
	if got := login(); got != http.StatusTooManyRequests {
		t.Fatalf("sixth invalid login = %d, want 429", got)
	}
}

func TestLoginSuccessResetsTheAccountAndClientLimit(t *testing.T) {
	h, err := New(verifier{}, sessions.New(time.Now), "https://example.com", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	h.limiter = newLoginLimiter(2, time.Minute, time.Now, 32)
	login := func(body string) int {
		r := httptest.NewRequest(http.MethodPost, "https://example.com/v1/sessions", strings.NewReader(body))
		r.RemoteAddr = "203.0.113.2:40000"
		r.Header.Set("Origin", "https://example.com")
		w := httptest.NewRecorder()
		h.Login(w, r)
		return w.Code
	}

	wrong := `{"id":"alice","password":"wrong password"}`
	if got := login(wrong); got != http.StatusUnauthorized {
		t.Fatalf("invalid login = %d", got)
	}
	if got := login(`{"id":"alice","password":"correct password"}`); got != http.StatusNoContent {
		t.Fatalf("valid login = %d", got)
	}
	for i := 0; i < 2; i++ {
		if got := login(wrong); got != http.StatusUnauthorized {
			t.Fatalf("invalid login after success %d = %d", i, got)
		}
	}
	if got := login(wrong); got != http.StatusTooManyRequests {
		t.Fatalf("login after refreshed limit = %d, want 429", got)
	}
}

func TestMalformedLoginDoesNotConsumeRateLimit(t *testing.T) {
	h, err := New(verifier{}, sessions.New(time.Now), "https://example.com", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	h.limiter = newLoginLimiter(1, time.Minute, time.Now, 32)
	login := func(body string) int {
		r := httptest.NewRequest(http.MethodPost, "https://example.com/v1/sessions", strings.NewReader(body))
		r.RemoteAddr = "203.0.113.3:40000"
		r.Header.Set("Origin", "https://example.com")
		w := httptest.NewRecorder()
		h.Login(w, r)
		return w.Code
	}
	for i := 0; i < 3; i++ {
		if got := login(`{"id":"alice","password":`); got != http.StatusBadRequest {
			t.Fatalf("malformed login = %d", got)
		}
	}
	if got := login(`{"id":"alice","password":"wrong password"}`); got != http.StatusUnauthorized {
		t.Fatalf("first validly-shaped invalid login = %d, want 401", got)
	}
	if got := login(`{"id":"alice","password":"wrong password"}`); got != http.StatusTooManyRequests {
		t.Fatalf("second validly-shaped invalid login = %d, want 429", got)
	}
}

func TestLoginLimiterOneClientCannotFillSharedCapacity(t *testing.T) {
	now := time.Unix(100, 0)
	limiter := newLoginLimiter(5, time.Minute, func() time.Time { return now }, 64)
	for i := 0; i < 64; i++ {
		limiter.Allow("203.0.113.1:40000", "account-"+strconv.Itoa(i))
	}
	if got := limiter.Allow("203.0.113.2:40000", "alice"); !got.Allowed {
		t.Fatal("one client exhausted capacity needed by another client")
	}
	if got := limiter.Allow("203.0.113.1:40001", "new-account"); got.Allowed || got.RetryAfter != time.Minute {
		t.Fatalf("client capacity result = %+v", got)
	}
	if got := limiter.Allow("203.0.113.1:40001", "account-0"); !got.Allowed {
		t.Fatal("client capacity blocked an existing account pair")
	}
	now = now.Add(time.Minute)
	if got := limiter.Allow("203.0.113.1:40001", "new-account"); !got.Allowed {
		t.Fatal("client capacity did not recover after expiry")
	}
}

func TestLoginLimiterIsBoundedAndConcurrent(t *testing.T) {
	now := time.Unix(100, 0)
	limiter := newLoginLimiter(5, time.Minute, func() time.Time { return now }, 2)
	if !limiter.Allow("203.0.113.1:1", "alice").Allowed || !limiter.Allow("203.0.113.2:1", "alice").Allowed {
		t.Fatal("failed to admit entries within capacity")
	}
	if got := limiter.Allow("203.0.113.3:1", "alice"); got.Allowed || got.RetryAfter < time.Second {
		t.Fatalf("capacity overflow result = %+v", got)
	}
	if len(limiter.entries) != 2 {
		t.Fatalf("limiter entries = %d, want bounded at 2", len(limiter.entries))
	}

	concurrent := newLoginLimiter(5, time.Minute, func() time.Time { return now }, 64)
	var allowed atomic.Int32
	var wg sync.WaitGroup
	for i := 0; i < 40; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if concurrent.Allow("203.0.113.4:1", "alice").Allowed {
				allowed.Add(1)
			}
		}()
	}
	wg.Wait()
	if got := allowed.Load(); got != 5 {
		t.Fatalf("concurrent allowed attempts = %d, want 5", got)
	}
}
