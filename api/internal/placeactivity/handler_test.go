package placeactivity

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/accounts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
	"github.com/thinhduyng/ai-travel-planner/api/internal/sessions"
)

type fakeStore struct {
	want      []WantToGo
	checkins  []CheckIn
	reviews   []Review
	wantError error
}

func (s *fakeStore) AddWantToGo(_ context.Context, actor, placeID string) (WantToGo, error) {
	item := WantToGo{ID: "want-1", ActorID: actor, PlaceID: placeID}
	s.want = append(s.want, item)
	return item, s.wantError
}
func (s *fakeStore) ListWantToGo(context.Context, string) ([]WantToGo, error) { return s.want, nil }
func (s *fakeStore) AddCheckIn(_ context.Context, actor, placeID string) (CheckIn, error) {
	item := CheckIn{ID: "check-1", ActorID: actor, PlaceID: placeID}
	s.checkins = append(s.checkins, item)
	return item, nil
}
func (s *fakeStore) ListCheckIns(context.Context, string) ([]CheckIn, error) { return s.checkins, nil }
func (s *fakeStore) AddReview(_ context.Context, actor, placeID string, stars int, text string) (Review, error) {
	item := Review{ID: "review-1", ActorID: actor, PlaceID: placeID, Stars: stars, Text: text}
	s.reviews = append(s.reviews, item)
	return item, nil
}
func (s *fakeStore) ListReviews(context.Context, string) ([]Review, error) { return s.reviews, nil }
func (s *fakeStore) DeleteReview(_ context.Context, id string) error {
	for i, review := range s.reviews {
		if review.ID == id {
			s.reviews = append(s.reviews[:i], s.reviews[i+1:]...)
			return nil
		}
	}
	return nil
}

func activityAuth(t *testing.T, handler http.Handler) http.Handler {
	t.Helper()
	store := sessions.New(time.Now)
	auth, err := authhttp.New(testVerifier{}, store, "https://example.test", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	token, err := store.Issue("member-1", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	protected := auth.Require(handler)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		r.AddCookie(&http.Cookie{Name: "__Host-session", Value: token})
		protected.ServeHTTP(w, r)
	})
}

type testVerifier struct{}

func (testVerifier) Verify(context.Context, string, string) (string, error) { return "", nil }

type activityCatalog struct{}

func (activityCatalog) Place(id string) (places.Place, bool) {
	if id != "p1" {
		return places.Place{}, false
	}
	return places.Place{ID: "p1", Name: "Museum", Lat: 10.1, Lon: 106.2}, true
}

func TestCreateCheckInRejectsUnknownCatalogPlace(t *testing.T) {
	store := &fakeStore{}
	handler := NewHandler(store, activityCatalog{})
	req := httptest.NewRequest(http.MethodPost, "https://example.test/v1/me/check-ins/unknown", nil)
	req.SetPathValue("place_id", "unknown")
	req.Header.Set("Origin", "https://example.test")
	rec := httptest.NewRecorder()
	activityAuth(t, http.HandlerFunc(handler.addCheckIn)).ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400: %s", rec.Code, rec.Body.String())
	}
	if len(store.checkins) != 0 {
		t.Fatal("unknown catalog place was checked in")
	}
}

func TestVisitMapReturnsCheckedInPublicCoordinates(t *testing.T) {
	store := &fakeStore{checkins: []CheckIn{{ID: "check-1", ActorID: "member-1", PlaceID: "p1"}}}
	handler := NewHandler(store, activityCatalog{})
	req := httptest.NewRequest(http.MethodGet, "https://example.test/v1/me/visit-map", nil)
	req.Header.Set("Origin", "https://example.test")
	rec := httptest.NewRecorder()
	activityAuth(t, http.HandlerFunc(handler.VisitMap)).ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), `"place_id":"p1"`) || !strings.Contains(rec.Body.String(), `"lat":10.1`) {
		t.Fatalf("missing public map point: %s", rec.Body.String())
	}
}

func TestAdminReviewModerationRequiresAdminRole(t *testing.T) {
	for _, test := range []struct {
		name string
		role accounts.Role
		want int
	}{
		{name: "member denied", role: accounts.RoleMember, want: http.StatusForbidden},
		{name: "admin allowed", role: accounts.RoleAdmin, want: http.StatusNoContent},
	} {
		t.Run(test.name, func(t *testing.T) {
			store := &fakeStore{reviews: []Review{{ID: "review-1", PlaceID: "p1"}}}
			handler := NewHandler(store)
			sessionStore := sessions.New(time.Now)
			auth, err := authhttp.New(testVerifier{}, sessionStore, "https://example.test", time.Hour)
			if err != nil {
				t.Fatal(err)
			}
			token, err := sessionStore.IssueActor(sessions.Actor{ID: "actor", Role: string(test.role)}, time.Hour)
			if err != nil {
				t.Fatal(err)
			}
			mux := http.NewServeMux()
			handler.Register(mux, auth)
			req := httptest.NewRequest(http.MethodDelete, "https://example.test/v1/admin/reviews/review-1", nil)
			req.SetPathValue("review_id", "review-1")
			req.Header.Set("Origin", "https://example.test")
			req.AddCookie(&http.Cookie{Name: "__Host-session", Value: token})
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, req)
			if rec.Code != test.want {
				t.Fatalf("status = %d, want %d: %s", rec.Code, test.want, rec.Body.String())
			}
		})
	}
}

func TestCreateReviewRequiresCheckIn(t *testing.T) {
	store := &fakeStore{}
	handler := NewHandler(store)
	req := httptest.NewRequest(http.MethodPost, "https://example.test/v1/places/p1/reviews", strings.NewReader(`{"stars":5,"text":"great"}`))
	req.SetPathValue("place_id", "p1")
	req.Header.Set("Origin", "https://example.test")
	rec := httptest.NewRecorder()
	activityAuth(t, http.HandlerFunc(handler.Review)).ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want 403: %s", rec.Code, rec.Body.String())
	}
	if len(store.reviews) != 0 {
		t.Fatal("review was created without a check-in")
	}
}

func TestCreateReviewAfterCheckIn(t *testing.T) {
	store := &fakeStore{checkins: []CheckIn{{ID: "check-1", ActorID: "member-1", PlaceID: "p1"}}}
	handler := NewHandler(store)
	req := httptest.NewRequest(http.MethodPost, "https://example.test/v1/places/p1/reviews", strings.NewReader(`{"stars":4,"text":"great"}`))
	req.SetPathValue("place_id", "p1")
	req.Header.Set("Origin", "https://example.test")
	rec := httptest.NewRecorder()
	activityAuth(t, http.HandlerFunc(handler.Review)).ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201: %s", rec.Code, rec.Body.String())
	}
	if len(store.reviews) != 1 || store.reviews[0].Stars != 4 {
		t.Fatalf("reviews = %#v", store.reviews)
	}
}

func TestCreateReviewRejectsInvalidStars(t *testing.T) {
	store := &fakeStore{checkins: []CheckIn{{ID: "check-1", ActorID: "member-1", PlaceID: "p1"}}}
	handler := NewHandler(store)
	req := httptest.NewRequest(http.MethodPost, "https://example.test/v1/places/p1/reviews", strings.NewReader(`{"stars":6,"text":"great"}`))
	req.SetPathValue("place_id", "p1")
	req.Header.Set("Origin", "https://example.test")
	rec := httptest.NewRecorder()
	activityAuth(t, http.HandlerFunc(handler.Review)).ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400: %s", rec.Code, rec.Body.String())
	}
	if len(store.reviews) != 0 {
		t.Fatal("invalid review was created")
	}
}
