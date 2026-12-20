// Command server runs the AI Travel Planner API.
package main

import (
	"context"
	"log"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
	"github.com/thinhduyng/ai-travel-planner/api/internal/server"
)

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stderr, nil)).With("service", "ai-travel-planner"))
	port := 8080
	if v := os.Getenv("PORT"); v != "" {
		p, err := strconv.Atoi(v)
		if err != nil || p < 1 || p > 65535 {
			log.Fatal("invalid PORT: must be an integer 1-65535")
		}
		port = p
	}
	catalog, err := places.Load("../data/atp-data-export")
	if err != nil {
		log.Fatalf("load place catalog: %v", err)
	}
	matrix, err := places.LoadTravelMatrix("../data/atp-data-export")
	if err != nil {
		log.Fatal("load travel matrix failed")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	opts, closeDB, err := backend(ctx, os.Getenv("DATABASE_URL"), os.Getenv("PUBLIC_ORIGIN"), catalog, matrix)
	cancel()
	if err != nil {
		log.Fatalf("configure backend: %v", err)
	}
	defer closeDB()
	if staticDir := resolveStaticDir(); staticDir != "" {
		opts.StaticDir = staticDir
	}
	opts.BuildCommit = os.Getenv("BUILD_COMMIT")
	srv := &http.Server{
		Addr:              ":" + strconv.Itoa(port),
		Handler:           server.New(opts),
		ReadHeaderTimeout: 5 * time.Second,
	}
	log.Printf("listening on :%d", port)
	log.Fatal(srv.ListenAndServe())
}

func resolveStaticDir() string {
	if dir := os.Getenv("WEB_DIST_DIR"); dir != "" {
		return dir
	}
	if _, err := os.Stat(filepath.Join("..", "web", "dist", "index.html")); err == nil {
		return filepath.Join("..", "web", "dist")
	}
	return ""
}
