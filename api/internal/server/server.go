// Package server wires the HTTP routes.
package server

import (
	"encoding/json"
	"log/slog"
	"net/http"

	"github.com/thinhduyng/ai-travel-planner/api/internal/agenthttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/companions"

	"github.com/thinhduyng/ai-travel-planner/api/internal/api"
	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/drafts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/grouphttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/holidays"
	"github.com/thinhduyng/ai-travel-planner/api/internal/itinerary"
	"github.com/thinhduyng/ai-travel-planner/api/internal/placeactivity"
	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
	"github.com/thinhduyng/ai-travel-planner/api/internal/planner"
	"github.com/thinhduyng/ai-travel-planner/api/internal/posts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/problemreports"
	"github.com/thinhduyng/ai-travel-planner/api/internal/profilehttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/telemetry"
)

// Options configures the server. A nil Planner means planner.Fake.
type Options struct {
	Planner        planner.Planner
	Catalog        *places.Catalog
	Auth           *authhttp.Handler
	Drafts         *drafts.Handler
	Groups         *grouphttp.Handler
	Profile        *profilehttp.Handler
	Agent          *agenthttp.Handler
	PlaceActivity  *placeactivity.Handler
	ProblemReports *problemreports.Handler
	Posts          *posts.Handler
	Companions     *companions.Handler
	StaticDir      string
	BuildCommit    string
}

const (
	serviceName        = "ai-travel-planner"
	unknownBuildCommit = "unknown"
)

// New returns the API's HTTP handler.
func New(opts Options) http.Handler {
	if opts.BuildCommit == "" {
		opts.BuildCommit = unknownBuildCommit
	}
	if opts.Planner == nil {
		opts.Planner = planner.Fake{}
	}
	mux := http.NewServeMux()
	if opts.Auth != nil && opts.Profile != nil {
		mux.Handle("GET /v1/me", opts.Auth.Require(http.HandlerFunc(opts.Profile.Me)))
		mux.Handle("PUT /v1/me/profile", opts.Auth.Require(http.HandlerFunc(opts.Profile.UpdateProfile)))
	}
	if opts.Auth != nil && opts.Agent != nil {
		mux.Handle("POST /v1/groups/{group_id}/agent/candidates", opts.Auth.Require(http.HandlerFunc(opts.Agent.Candidates)))
		mux.Handle("POST /v1/drafts/{draft_id}/agent/schedule", opts.Auth.Require(http.HandlerFunc(opts.Agent.GenerateSchedule)))
	}
	if opts.Auth != nil && opts.PlaceActivity != nil {
		opts.PlaceActivity.Register(mux, opts.Auth)
	}
	if opts.Auth != nil && opts.ProblemReports != nil {
		opts.ProblemReports.Register(mux, opts.Auth)
	}
	if opts.Auth != nil && opts.Posts != nil {
		opts.Posts.Register(mux, opts.Auth)
	}
	if opts.Auth != nil && opts.Companions != nil {
		opts.Companions.Register(mux, opts.Auth)
	}
	mux.Handle("GET /v1/holidays", holidays.NewHandler())
	places.Register(mux, opts.Catalog)
	if opts.Auth != nil {
		mux.HandleFunc("POST /v1/sessions", opts.Auth.Login)
		mux.HandleFunc("POST /v1/sessions/logout", opts.Auth.Logout)
		mux.Handle("POST /v1/telemetry/planning-session", opts.Auth.Require(telemetry.PlanningSessionHandler{}))
	}
	if opts.Auth != nil && opts.Groups != nil {
		opts.Groups.Register(mux, opts.Auth)
	}
	if opts.Auth != nil && opts.Drafts != nil {
		opts.Drafts.Register(mux, opts.Auth)
	}
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	mux.HandleFunc("GET /version", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"service": serviceName, "commit": opts.BuildCommit})
	})
	// Routes for the contract endpoints come from the OpenAPI spec (internal/api).
	api.HandlerWithOptions(&itinerary.Handler{Planner: opts.Planner}, api.StdHTTPServerOptions{BaseRouter: mux})
	if opts.StaticDir != "" {
		mux.Handle("/", spaHandler(opts.StaticDir))
	}
	return recoverer(mux)
}

// recoverer turns panics into a generic 500 with no internals (contract §3.6).
func recoverer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if v := recover(); v != nil {
				slog.ErrorContext(r.Context(), "panic", "value", v)
				writeJSON(w, http.StatusInternalServerError, map[string]any{
					"error": map[string]any{"code": "INTERNAL_ERROR", "message": "Something went wrong", "details": []any{}},
				})
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
