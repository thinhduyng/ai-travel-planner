package grouphttp_test

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/database"
	"github.com/thinhduyng/ai-travel-planner/api/internal/grouphttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/groupstore"
	"github.com/thinhduyng/ai-travel-planner/api/internal/server"
	"github.com/thinhduyng/ai-travel-planner/api/internal/sessions"
)

type verifier struct{}

func (verifier) Verify(_ context.Context, id, _ string) (string, error) { return id, nil }
func TestPostgresGroupHTTP(t *testing.T) {
	dsn := os.Getenv("DATABASE_TEST_URL")
	if dsn == "" {
		t.Skip("DATABASE_TEST_URL is not set")
	}
	ctx := context.Background()
	admin, err := database.Open(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	schema := fmt.Sprintf("group_http_%d", time.Now().UnixNano())
	if _, err = admin.ExecContext(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = admin.ExecContext(ctx, "DROP SCHEMA "+schema+" CASCADE"); _ = admin.Close() })
	u, err := url.Parse(dsn)
	if err != nil {
		t.Fatal(err)
	}
	q := u.Query()
	q.Set("search_path", schema)
	u.RawQuery = q.Encode()
	db, err := database.Open(ctx, u.String())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	if err = database.Migrate(ctx, db, []database.Migration{{Name: "groups", SQL: groupstore.Migration}, {Name: "invites", SQL: groupstore.InvitationMigration}}); err != nil {
		t.Fatal(err)
	}
	auth, err := authhttp.New(verifier{}, sessions.New(time.Now), "https://example.com", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	handler := server.New(server.Options{Auth: auth, Groups: grouphttp.New(groupstore.New(db))})
	request := func(method, path, body string, cookie *http.Cookie) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, "https://example.com"+path, strings.NewReader(body))
		r.Header.Set("Origin", "https://example.com")
		if cookie != nil {
			r.AddCookie(cookie)
		}
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		return w
	}
	check := func(w *httptest.ResponseRecorder, status int) {
		t.Helper()
		if w.Code != status {
			t.Fatalf("got %d want %d: %s", w.Code, status, w.Body.String())
		}
	}
	login := func(id string) *http.Cookie {
		w := request("POST", "/v1/sessions", fmt.Sprintf(`{"id":%q,"password":"test"}`, id), nil)
		check(w, 204)
		return w.Result().Cookies()[0]
	}
	alice, bob, eve := login("alice"), login("bob"), login("eve")
	w := request("POST", "/v1/groups", `{"total_cap_vnd":0}`, alice)
	check(w, 201)
	var group grouphttp.Group
	if err = json.Unmarshal(w.Body.Bytes(), &group); err != nil {
		t.Fatal(err)
	}
	path := "/v1/groups/" + group.ID
	if len(group.Members) != 1 || group.Members[0].ID != "alice" || group.Members[0].Cap != nil {
		t.Fatalf("creator: %+v", group)
	}
	check(request("GET", path, "", bob), 403)
	listGroups := func(cookie *http.Cookie) []grouphttp.Group {
		t.Helper()
		resp := request("GET", "/v1/groups", "", cookie)
		check(resp, 200)
		var payload struct {
			Groups []grouphttp.Group `json:"groups"`
		}
		if err := json.Unmarshal(resp.Body.Bytes(), &payload); err != nil {
			t.Fatal(err)
		}
		return payload.Groups
	}
	if got := listGroups(alice); len(got) != 1 || got[0].ID != group.ID {
		t.Fatalf("alice list before invite: %+v", got)
	}
	if got := listGroups(bob); len(got) != 0 {
		t.Fatalf("bob list before invite: %+v", got)
	}
	check(request("PUT", path+"/cap", `{"total_cap_vnd":100}`, bob), 403)
	check(request("POST", path+"/invites", "", bob), 403)
	invite := func() string {
		w := request("POST", path+"/invites", "", alice)
		check(w, 201)
		var v struct {
			Token      string `json:"token"`
			RedeemPath string `json:"redeem_path"`
		}
		if err := json.Unmarshal(w.Body.Bytes(), &v); err != nil {
			t.Fatal(err)
		}
		if len(v.Token) != 43 || v.RedeemPath != "/v1/group-invites/"+v.Token+"/join" {
			t.Fatal("invalid invite response")
		}
		return v.Token
	}
	token := invite()
	join := "/v1/group-invites/" + token + "/join"
	check(request("POST", join, "", bob), 200)
	check(request("POST", join, "", eve), 400)
	check(request("PUT", path+"/members/bob/cap", `{"cap_vnd":10}`, alice), 403)
	check(request("PUT", path+"/members/bob/cap", `{"cap_vnd":0}`, bob), 204)
	check(request("PUT", path+"/cap", `{"total_cap_vnd":200}`, bob), 204)
	w = request("GET", path, "", alice)
	check(w, 200)
	if err = json.Unmarshal(w.Body.Bytes(), &group); err != nil {
		t.Fatal(err)
	}
	if group.Cap != 200 || len(group.Members) != 2 || group.Members[0].Cap != nil || group.Members[1].Cap == nil || *group.Members[1].Cap != 0 {
		t.Fatalf("caps: %+v", group)
	}
	if got := listGroups(bob); len(got) != 1 || got[0].ID != group.ID || len(got[0].Members) != 2 {
		t.Fatalf("bob list after join: %+v", got)
	}
	if got := listGroups(eve); len(got) != 0 {
		t.Fatalf("eve list: %+v", got)
	}
	expired := invite()
	hash := sha256.Sum256([]byte(expired))
	if _, err = db.ExecContext(ctx, `UPDATE group_invitations SET expires_at=now()-interval '1 second' WHERE token_hash=$1`, hash[:]); err != nil {
		t.Fatal(err)
	}
	check(request("POST", "/v1/group-invites/"+expired+"/join", "", eve), 400)
	// A membership insertion failure must roll back token consumption too.
	rollback := invite()
	if _, err = db.ExecContext(ctx, `ALTER TABLE group_members ADD CONSTRAINT reject_blocked CHECK (member_id <> 'blocked')`); err != nil {
		t.Fatal(err)
	}
	blocked := login("blocked")
	check(request("POST", "/v1/group-invites/"+rollback+"/join", "", blocked), 500)
	check(request("POST", "/v1/group-invites/"+rollback+"/join", "", eve), 200)
	concurrent := invite()
	var wg sync.WaitGroup
	codes := make([]int, 2)
	for i, cookie := range []*http.Cookie{bob, eve} {
		wg.Add(1)
		go func(i int, c *http.Cookie) {
			defer wg.Done()
			codes[i] = request("POST", "/v1/group-invites/"+concurrent+"/join", "", c).Code
		}(i, cookie)
	}
	wg.Wait()
	if (codes[0] != 200 || codes[1] != 400) && (codes[1] != 200 || codes[0] != 400) {
		t.Fatalf("single-use concurrency: %v", codes)
	}
}
