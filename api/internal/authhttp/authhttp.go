// Package authhttp provides isolated session handlers and authentication middleware.
package authhttp

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/accounts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/sessions"
)

// Verifier authenticates credentials and returns a trusted actor ID.
type Verifier interface {
	Verify(context.Context, string, string) (string, error)
}

// ActorVerifier authenticates credentials and returns a trusted actor and role.
type ActorVerifier interface {
	VerifyActor(context.Context, string, string) (accounts.Identity, error)
}

// Handler provides session authentication over HTTP.
type Handler struct {
	verifier      Verifier
	actorVerifier ActorVerifier
	sessions      *sessions.Store
	origin        string
	secure        bool
	lifetime      time.Duration
	limiter       *loginLimiter
}
type actorKey struct{}

// New requires the exact public origin (scheme and authority only): any HTTPS
// origin for production, or a loopback HTTP origin (localhost, 127.0.0.1, ::1)
// for local development. Browsers must send that Origin on login, logout, and
// every unsafe request; proxies must preserve it, and cross-origin clients are
// not supported.
func New(v Verifier, s *sessions.Store, origin string, lifetime time.Duration) (*Handler, error) {
	u, err := url.Parse(origin)
	if err != nil || u.Host == "" || u.User != nil || u.Path != "" || u.RawQuery != "" || u.Fragment != "" || origin != u.Scheme+"://"+u.Host || v == nil || s == nil || lifetime <= 0 {
		return nil, errors.New("invalid auth configuration")
	}
	if !isAllowedOrigin(u) {
		return nil, errors.New("invalid auth configuration")
	}
	actorVerifier, _ := v.(ActorVerifier)
	return &Handler{
		verifier:      v,
		actorVerifier: actorVerifier,
		sessions:      s,
		origin:        origin,
		secure:        u.Scheme == "https",
		lifetime:      lifetime,
		limiter:       newLoginLimiter(defaultLoginLimit, defaultLoginWindow, time.Now, maxLoginLimiterEntries),
	}, nil
}

func isAllowedOrigin(u *url.URL) bool {
	if strings.HasSuffix(u.Host, ":") {
		return false
	}
	if port := u.Port(); port != "" {
		p, err := strconv.Atoi(port)
		if err != nil || p < 1 || p > 65535 || port != strconv.Itoa(p) {
			return false
		}
	}
	if u.Scheme == "https" {
		return true
	}
	if u.Scheme != "http" {
		return false
	}
	switch u.Hostname() {
	case "localhost", "127.0.0.1", "::1":
		return true
	default:
		return false
	}
}

// Actor returns the authenticated actor ID, or an empty string outside Require.
func Actor(ctx context.Context) string {
	actor, _ := ctx.Value(actorKey{}).(sessions.Actor)
	return actor.ID
}

// Role returns the authenticated actor role, or an empty role outside Require.
func Role(ctx context.Context) accounts.Role {
	actor, _ := ctx.Value(actorKey{}).(sessions.Actor)
	return accounts.Role(actor.Role)
}
func fail(w http.ResponseWriter, status int, code, message string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{"error": map[string]any{"code": code, "message": message, "details": []string{}}})
}
func (h *Handler) sameOrigin(r *http.Request) bool {
	return len(r.Header.Values("Origin")) == 1 && r.Header.Get("Origin") == h.origin
}
func (h *Handler) cookieName() string {
	if h.secure {
		return "__Host-session"
	}
	return "session"
}
func (h *Handler) token(r *http.Request) string {
	c, err := r.Cookie(h.cookieName())
	if err != nil {
		return ""
	}
	return c.Value
}
func (h *Handler) cookie(value string, maxAge int) *http.Cookie {
	if h.secure {
		return &http.Cookie{Name: "__Host-session", Value: value, Path: "/", Secure: true, HttpOnly: true, SameSite: http.SameSiteStrictMode, MaxAge: maxAge}
	}
	//nolint:gosec // G124: loopback HTTP origins (localhost/127.0.0.1/::1) cannot transmit Secure cookies over plain HTTP.
	return &http.Cookie{Name: "session", Value: value, Path: "/", Secure: false, HttpOnly: true, SameSite: http.SameSiteStrictMode, MaxAge: maxAge}
}

// Login verifies credentials and replaces the current browser session.
func (h *Handler) Login(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		fail(w, 405, "method_not_allowed", "Method not allowed")
		return
	}
	if !h.sameOrigin(r) {
		fail(w, 403, "forbidden", "Forbidden")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	var input struct {
		ID       string `json:"id"`
		Password string `json:"password"`
	}
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(&input); err != nil {
		fail(w, 400, "invalid_request", "Invalid request")
		return
	}
	if err := dec.Decode(new(any)); err != io.EOF || strings.TrimSpace(input.ID) == "" || input.Password == "" {
		fail(w, 400, "invalid_request", "Invalid request")
		return
	}
	limit := h.limiter.Allow(r.RemoteAddr, input.ID)
	if !limit.Allowed {
		retryAfter := int((limit.RetryAfter + time.Second - 1) / time.Second)
		if retryAfter < 1 {
			retryAfter = 1
		}
		w.Header().Set("Retry-After", strconv.Itoa(retryAfter))
		fail(w, http.StatusTooManyRequests, "too_many_requests", "Too many login attempts")
		return
	}
	var actor sessions.Actor
	if h.actorVerifier != nil {
		identity, verifyErr := h.actorVerifier.VerifyActor(r.Context(), input.ID, input.Password)
		if verifyErr != nil {
			if errors.Is(verifyErr, accounts.ErrInvalidCredentials) {
				fail(w, 401, "unauthorized", "Invalid credentials")
			} else {
				fail(w, 500, "internal_error", "Internal error")
			}
			return
		}
		actor = sessions.Actor{ID: identity.ID, Role: string(identity.Role)}
	} else {
		id, verifyErr := h.verifier.Verify(r.Context(), input.ID, input.Password)
		if verifyErr != nil {
			if errors.Is(verifyErr, accounts.ErrInvalidCredentials) {
				fail(w, 401, "unauthorized", "Invalid credentials")
			} else {
				fail(w, 500, "internal_error", "Internal error")
			}
			return
		}
		actor = sessions.Actor{ID: id, Role: string(accounts.RoleMember)}
	}
	value, err := h.sessions.IssueActor(actor, h.lifetime)
	if err != nil {
		fail(w, 500, "internal_error", "Internal error")
		return
	}
	h.limiter.Reset(r.RemoteAddr, input.ID)
	h.sessions.Revoke(h.token(r))
	http.SetCookie(w, h.cookie(value, 0))
	w.WriteHeader(http.StatusNoContent)
}

// Logout revokes the supplied session and clears the browser cookie.
func (h *Handler) Logout(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		fail(w, 405, "method_not_allowed", "Method not allowed")
		return
	}
	if !h.sameOrigin(r) {
		fail(w, 403, "forbidden", "Forbidden")
		return
	}
	h.sessions.Revoke(h.token(r))
	http.SetCookie(w, h.cookie("", -1))
	w.WriteHeader(http.StatusNoContent)
}

// RequireRole restricts an authenticated request to one of the supplied roles.
func (h *Handler) RequireRole(roles ...accounts.Role) func(http.Handler) http.Handler {
	allowed := make(map[accounts.Role]struct{}, len(roles))
	for _, role := range roles {
		allowed[role] = struct{}{}
	}
	return func(next http.Handler) http.Handler {
		return h.Require(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if _, ok := allowed[Role(r.Context())]; !ok {
				fail(w, http.StatusForbidden, "forbidden", "Insufficient role")
				return
			}
			next.ServeHTTP(w, r)
		}))
	}
}

// Require authenticates requests and protects unsafe methods against CSRF.
func (h *Handler) Require(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead && r.Method != http.MethodOptions && !h.sameOrigin(r) {
			fail(w, 403, "forbidden", "Forbidden")
			return
		}
		actor, ok := h.sessions.LookupActor(h.token(r))
		if !ok {
			fail(w, 401, "unauthorized", "Authentication required")
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), actorKey{}, actor)))
	})
}
