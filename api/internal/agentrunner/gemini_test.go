package agentrunner

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/thinhduyng/ai-travel-planner/api/internal/agenthttp"
)

func TestGeminiClientScoreAndScheduleOffline(t *testing.T) {
	const fakeKey = "test-secret-key-never-leak"
	var sawHeader string
	var sawPath string
	var sawMime string

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		sawHeader = r.Header.Get("x-goog-api-key")
		sawPath = r.URL.Path
		if strings.Contains(r.URL.RawQuery, fakeKey) {
			t.Error("API key must be passed via header, never query string")
		}
		var req geminiRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			t.Fatalf("decode request: %v", err)
		}
		sawMime = req.GenerationConfig.ResponseMimeType
		w.Header().Set("Content-Type", "application/json")
		resp := map[string]any{
			"candidates": []map[string]any{{
				"content": map[string]any{
					"parts": []map[string]any{{
						"text": `{"candidates":[{"place_id":"p01","score":9.2,"reason":"Great coffee spot"}]}`,
					}},
				},
			}},
			"usageMetadata": map[string]any{
				"promptTokenCount":     210,
				"candidatesTokenCount": 45,
			},
		}
		_ = json.NewEncoder(w).Encode(resp)
	}))
	defer srv.Close()

	client, err := NewGeminiClient(GeminiConfig{
		APIKey:  fakeKey,
		Model:   DefaultGeminiModel,
		BaseURL: srv.URL,
		Client:  srv.Client(),
	})
	if err != nil {
		t.Fatalf("NewGeminiClient: %v", err)
	}
	out, usage, err := client.ScoreCandidates(context.Background(), CandidatePrompt{
		Trip: agenthttp.TripRequest{Dates: []string{"2026-12-14"}, DailyStart: "08:00", DailyEnd: "18:00", StartPlaceID: "p01"},
	})
	if err != nil {
		t.Fatalf("ScoreCandidates: %v", err)
	}
	if sawHeader != fakeKey {
		t.Fatalf("x-goog-api-key header = %q, want key", sawHeader)
	}
	if sawPath != "/models/"+DefaultGeminiModel+":generateContent" {
		t.Fatalf("path = %q", sawPath)
	}
	if sawMime != "application/json" {
		t.Fatalf("responseMimeType = %q", sawMime)
	}
	if len(out.Candidates) != 1 || out.Candidates[0].PlaceID != "p01" {
		t.Fatalf("unexpected candidates: %+v", out.Candidates)
	}
	if usage.PromptTokens != 210 || usage.CandidatesTokens != 45 {
		t.Fatalf("unexpected usage: %+v", usage)
	}
}

func TestGeminiClientSanitizesErrorsAndRejectsUnknownFields(t *testing.T) {
	const fakeKey = "super-secret-api-key"
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/models/err-model:generateContent" {
			http.Error(w, "provider error containing "+fakeKey, http.StatusTooManyRequests)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"candidates":[{"content":{"parts":[{"text":"{\"stops\":[],\"extra_unknown\":true}"}]}}]}`))
	}))
	defer srv.Close()

	errClient, err := NewGeminiClient(GeminiConfig{APIKey: fakeKey, Model: "err-model", BaseURL: srv.URL, Client: srv.Client()})
	if err != nil {
		t.Fatal(err)
	}
	_, _, err = errClient.ProposeSchedule(context.Background(), SchedulePrompt{})
	if err == nil {
		t.Fatal("expected error on 429")
	}
	if strings.Contains(err.Error(), fakeKey) {
		t.Fatalf("error leaked API key: %v", err)
	}

	strictClient, err := NewGeminiClient(GeminiConfig{APIKey: fakeKey, Model: "strict-model", BaseURL: srv.URL, Client: srv.Client()})
	if err != nil {
		t.Fatal(err)
	}
	_, _, err = strictClient.ProposeSchedule(context.Background(), SchedulePrompt{})
	if !errors.Is(err, ErrInvalidModelOutput) {
		t.Fatalf("expected ErrInvalidModelOutput on unknown field, got %v", err)
	}
}

func TestGeminiFromEnvReturnsNilWhenUnset(t *testing.T) {
	t.Setenv("LLM_API_KEY", "")
	t.Setenv("LLM_PROVIDER", "")
	c, err := GeminiFromEnv()
	if err != nil || c != nil {
		t.Fatalf("expected (nil, nil) when key unset, got (%v, %v)", c, err)
	}
}
