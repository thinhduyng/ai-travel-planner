package main

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/accounts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/database"
	"github.com/thinhduyng/ai-travel-planner/api/internal/drafts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/grouphttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/groupstore"
	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
	"github.com/thinhduyng/ai-travel-planner/api/internal/planvalidation"
	"github.com/thinhduyng/ai-travel-planner/api/internal/server"
	"github.com/thinhduyng/ai-travel-planner/api/internal/sessions"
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
	err = database.Migrate(ctx, db, []database.Migration{{Name: "001_accounts", SQL: accounts.Migration}, {Name: "002_groups", SQL: groupstore.Migration}, {Name: "003_invitations", SQL: groupstore.InvitationMigration}})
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
	opts.Groups = grouphttp.New(groupstore.New(db))
	opts.Drafts = drafts.NewHandler(drafts.New(db, validator))
	return opts, closeDB, nil
}
