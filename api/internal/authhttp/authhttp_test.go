package authhttp

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/accounts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/sessions"
)

type verifier struct{}

func (verifier) Verify(_ context.Context, id, password string) (string, error) {
	if id == "alice" && password == "correct password" {
		return "trusted-alice", nil
	}
	return "", accounts.ErrInvalidCredentials
}
func TestLoginAndSession(t *testing.T) {
	now := time.Now()
	store := sessions.New(func() time.Time { return now })
	h, err := New(verifier{}, store, "https://example.com", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	request := func(handler http.Handler, method, body, origin string, cookie *http.Cookie) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, "https://example.com/", strings.NewReader(body))
		if origin != "" {
			r.Header.Set("Origin", origin)
		}
		if cookie != nil {
			r.AddCookie(cookie)
		}
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		return w
	}
	login := http.HandlerFunc(h.Login)
	logout := http.HandlerFunc(h.Logout)
	protected := h.Require(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { _, _ = w.Write([]byte(Actor(r.Context()))) }))
	good := `{"id":"alice","password":"correct password"}`
	for _, tc := range []struct {
		body, origin string
		status       int
	}{
		{good, "https://evil.com", 403}, {good, "", 403}, {`{"id":"alice","password":"wrong"}`, "https://example.com", 401},
		{`{"id":"alice","password":"correct password","actor":"admin"}`, "https://example.com", 400},
		{good + good, "https://example.com", 400}, {strings.Repeat("x", 20000), "https://example.com", 400},
	} {
		if w := request(login, "POST", tc.body, tc.origin, nil); w.Code != tc.status {
			t.Errorf("login status = %d, want %d", w.Code, tc.status)
		}
	}
	if w := request(protected, "GET", "", "", nil); w.Code != 401 {
		t.Errorf("missing session = %d", w.Code)
	}
	if w := request(protected, "GET", "", "", &http.Cookie{Name: "__Host-session", Value: "trusted-alice"}); w.Code != 401 {
		t.Errorf("forged session = %d", w.Code)
	}
	w := request(login, "POST", good, "https://example.com", nil)
	if w.Code != 204 {
		t.Fatalf("login = %d: %s", w.Code, w.Body.String())
	}
	cookies := w.Result().Cookies()
	if len(cookies) != 1 {
		t.Fatal("missing cookie")
	}
	c := cookies[0]
	if c.Name != "__Host-session" || !c.Secure || !c.HttpOnly || c.SameSite != http.SameSiteStrictMode || c.Domain != "" || c.Path != "/" {
		t.Errorf("unsafe cookie: %+v", c)
	}
	if w = request(protected, "GET", "", "", c); w.Code != 200 || w.Body.String() != "trusted-alice" {
		t.Errorf("actor = %d %q", w.Code, w.Body.String())
	}
	if w = request(protected, "POST", "", "https://evil.com", c); w.Code != 403 {
		t.Errorf("write csrf = %d", w.Code)
	}
	w = request(login, "POST", good, "https://example.com", c)
	if w.Code != 204 {
		t.Fatal(w.Code)
	}
	c2 := w.Result().Cookies()[0]
	if c.Value == c2.Value {
		t.Error("session not rotated")
	}
	if w = request(protected, "GET", "", "", c); w.Code != 401 {
		t.Error("old session remains valid")
	}
	if w = request(logout, "POST", "", "https://evil.com", c2); w.Code != 403 {
		t.Error("logout csrf accepted")
	}
	if w = request(logout, "POST", "", "https://example.com", c2); w.Code != 204 {
		t.Error("logout failed")
	}
	if w = request(protected, "GET", "", "", c2); w.Code != 401 {
		t.Error("logout did not revoke")
	}
	w = request(login, "POST", good, "https://example.com", nil)
	c3 := w.Result().Cookies()[0]
	now = now.Add(time.Hour)
	if w = request(protected, "GET", "", "", c3); w.Code != 401 {
		t.Error("expired session accepted")
	}
}

func TestRequireRole(t *testing.T) {
	store := sessions.New(time.Now)
	h, err := New(verifier{}, store, "https://example.com", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	memberToken, err := store.IssueActor(sessions.Actor{ID: "member", Role: string(accounts.RoleMember)}, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	adminToken, err := store.IssueActor(sessions.Actor{ID: "admin", Role: string(accounts.RoleAdmin)}, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	handler := h.RequireRole(accounts.RoleAdmin)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}))
	request := func(token string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(http.MethodGet, "https://example.com/", nil)
		r.AddCookie(&http.Cookie{Name: "__Host-session", Value: token})
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		return w
	}
	if got := request(memberToken).Code; got != http.StatusForbidden {
		t.Fatalf("member status = %d, want 403", got)
	}
	if got := request(adminToken).Code; got != http.StatusNoContent {
		t.Fatalf("admin status = %d, want 204", got)
	}
}

func TestOriginValidationAndLoopbackHTTP(t *testing.T) {
	store := sessions.New(time.Now)
	for _, valid := range []string{
		"https://example.com",
		"https://example.com:8443",
		"https://localhost:8443",
		"http://localhost",
		"http://localhost:8080",
		"http://localhost:5173",
		"http://127.0.0.1",
		"http://127.0.0.1:8080",
		"http://[::1]",
		"http://[::1]:8080",
	} {
		if _, err := New(verifier{}, store, valid, time.Hour); err != nil {
			t.Errorf("valid origin %q rejected: %v", valid, err)
		}
	}
	for _, invalid := range []string{
		"",
		"http://example.com",
		"http://example.com:8080",
		"http://localhost.evil.com",
		"http://localhost.evil.com:8080",
		"http://127.0.0.1.evil.com:8080",
		"http://192.168.1.10:8080",
		"http://LOCALHOST:8080",
		"http://localhost:8080/",
		"http://localhost:8080/path",
		"http://localhost:8080?x=1",
		"http://user@localhost:8080",
		"http://localhost:",
		"http://localhost:0",
		"http://localhost:65536",
		"http://localhost:08080",
		"https://example.com/",
		"https://example.com:",
		"ftp://localhost:8080",
	} {
		if _, err := New(verifier{}, store, invalid, time.Hour); err == nil {
			t.Errorf("invalid origin %q accepted", invalid)
		}
	}

	h, err := New(verifier{}, sessions.New(time.Now), "http://localhost:8080", time.Hour)
	if err != nil {
		t.Fatalf("loopback handler: %v", err)
	}
	protected := h.Require(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(Actor(r.Context())))
	}))
	req := func(handler http.Handler, method, body, origin string, c *http.Cookie) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, "http://localhost:8080/", strings.NewReader(body))
		if origin != "" {
			r.Header.Set("Origin", origin)
		}
		if c != nil {
			r.AddCookie(c)
		}
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		return w
	}

	w := req(http.HandlerFunc(h.Login), http.MethodPost, `{"id":"alice","password":"correct password"}`, "http://localhost:8080", nil)
	if w.Code != http.StatusNoContent {
		t.Fatalf("loopback login status = %d", w.Code)
	}
	cookies := w.Result().Cookies()
	if len(cookies) != 1 {
		t.Fatalf("expected 1 cookie, got %d", len(cookies))
	}
	c := cookies[0]
	if c.Name != "session" || c.Secure || !c.HttpOnly || c.SameSite != http.SameSiteStrictMode || c.Domain != "" || c.Path != "/" {
		t.Fatalf("unexpected loopback cookie: %+v", c)
	}
	if w = req(protected, http.MethodGet, "", "", c); w.Code != http.StatusOK || w.Body.String() != "trusted-alice" {
		t.Errorf("loopback protected GET = %d %q", w.Code, w.Body.String())
	}
	if w = req(protected, http.MethodPost, "", "http://evil.com", c); w.Code != http.StatusForbidden {
		t.Errorf("loopback cross-origin POST = %d, want 403", w.Code)
	}
	if w = req(protected, http.MethodPost, "", "http://localhost:8080", c); w.Code != http.StatusOK {
		t.Errorf("loopback same-origin POST = %d, want 200", w.Code)
	}
	if w = req(http.HandlerFunc(h.Logout), http.MethodPost, "", "http://localhost:8080", c); w.Code != http.StatusNoContent {
		t.Errorf("loopback logout = %d, want 204", w.Code)
	}
	if w = req(protected, http.MethodGet, "", "", c); w.Code != http.StatusUnauthorized {
		t.Errorf("revoked loopback session = %d, want 401", w.Code)
	}
}
