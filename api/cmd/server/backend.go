package main

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/accounts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/agenthttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/agentrunner"
	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/companions"
	"github.com/thinhduyng/ai-travel-planner/api/internal/database"
	"github.com/thinhduyng/ai-travel-planner/api/internal/drafts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/grouphttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/groupstore"
	"github.com/thinhduyng/ai-travel-planner/api/internal/placeactivity"
	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
	"github.com/thinhduyng/ai-travel-planner/api/internal/planvalidation"
	"github.com/thinhduyng/ai-travel-planner/api/internal/posts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/problemreports"
	"github.com/thinhduyng/ai-travel-planner/api/internal/profilehttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/profiles"
	"github.com/thinhduyng/ai-travel-planner/api/internal/server"
	"github.com/thinhduyng/ai-travel-planner/api/internal/sessions"
	"github.com/thinhduyng/ai-travel-planner/api/internal/spending"
	"github.com/thinhduyng/ai-travel-planner/api/internal/telemetry"
	"github.com/thinhduyng/ai-travel-planner/api/internal/weather"
)

func backend(ctx context.Context, dsn, origin string, catalog *places.Catalog, matrix *places.TravelMatrix) (server.Options, func(), error) {
	opts := server.Options{Catalog: catalog}
	noop := func() {}
	if dsn == "" && origin == "" {
		return opts, noop, nil
	}
	if dsn == "" || origin == "" {
		return opts, noop, errors.New("DATABASE_URL and PUBLIC_ORIGIN must both be configured")
	}
	db, err := database.Open(ctx, dsn)
	if err != nil {
		return opts, noop, err
	}
	closeDB := func() { _ = db.Close() }
	auth, err := authhttp.New(accounts.New(db), sessions.New(time.Now), origin, 12*time.Hour)
	if err != nil {
		closeDB()
		return opts, noop, err
	}
	err = database.Migrate(ctx, db, []database.Migration{{Name: "001_accounts", SQL: accounts.Migration}, {Name: "002_groups", SQL: groupstore.Migration}, {Name: "003_invitations", SQL: groupstore.InvitationMigration}, {Name: "004_account_profiles", SQL: profiles.Migration}, {Name: "005_account_roles", SQL: accounts.RolesMigration}, {Name: "006_place_activity", SQL: placeactivity.Migration}, {Name: "007_problem_reports", SQL: problemreports.Migration}, {Name: "008_posts", SQL: posts.Migration}, {Name: "009_post_interactions", SQL: posts.InteractionsMigration}, {Name: "010_companions", SQL: companions.Migration}, {Name: "011_problem_reports_place_categories", SQL: problemreports.PlaceCategoriesMigration}, {Name: "012_companion_safety", SQL: companions.SafetyMigration}})
	if err == nil {
		err = drafts.Migrate(ctx, db)
	}
	if err != nil {
		closeDB()
		return opts, noop, errors.New("database schema migration failed")
	}
	client := &http.Client{Timeout: 8 * time.Second}
	validator := &planvalidation.Service{Catalog: catalog, Matrix: matrix, Weather: func(ctx context.Context, id string) (weather.Forecast, error) {
		place, ok := catalog.Place(id)
		if !ok {
			return weather.Forecast{}, errors.New("unknown place")
		}
		return weather.Fetch(ctx, client, place.Lat, place.Lon, time.Now())
	}}
	opts.Auth = auth
	groupStore := groupstore.New(db)
	profileStore := profiles.New(db)
	draftStore := drafts.New(db, validator)
	draftStore.SetTelemetry(telemetry.SlogSink{})
	opts.Groups = grouphttp.New(groupStore)
	opts.Profile = profilehttp.New(profileStore)
	opts.Drafts = drafts.NewHandler(draftStore)
	opts.PlaceActivity = placeactivity.NewHandler(placeactivity.NewStore(db), catalog)
	opts.ProblemReports = problemreports.NewHandler(problemreports.NewStore(db))
	opts.Posts = posts.NewHandler(posts.NewStore(db))
	var runner agenthttp.Runner
	geminiClient, err := agentrunner.GeminiFromEnv()
	if err != nil {
		closeDB()
		return opts, noop, err
	}
	if geminiClient != nil {
		runner = agentrunner.New(geminiClient)
		opts.Companions = companions.NewHandler(companions.NewStore(db, geminiClient))
	} else {
		opts.Companions = companions.NewHandler(companions.NewStore(db))
	}
	opts.Agent = agenthttp.NewHandler(
		groupStore, draftStore, profileStore, catalog, matrix, validator, validator.Weather,
		func(members map[string]*int64, selections []spending.Selection) (spending.Result, error) {
			return spending.Calculate(catalog, nil, members, selections)
		},
		runner,
	)
	return opts, closeDB, nil
}
