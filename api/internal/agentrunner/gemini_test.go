package agentrunner

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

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

func TestGeminiClientCompanionScoreUsesOnlyInterests(t *testing.T) {
	const fakeKey = "companion-test-key"
	var requestBody []byte
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		requestBody, _ = io.ReadAll(r.Body)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"candidates":[{"content":{"parts":[{"text":"{\"score\":87,\"reason\":\"Both enjoy museums and coffee\"}"}]}}]}`))
	}))
	defer srv.Close()

	client, err := NewGeminiClient(GeminiConfig{APIKey: fakeKey, BaseURL: srv.URL, Client: srv.Client()})
	if err != nil {
		t.Fatal(err)
	}
	score, reason, err := client.Score(context.Background(), []string{"museum", "coffee"}, []string{"coffee", "parks"})
	if err != nil {
		t.Fatalf("Score: %v", err)
	}
	if score != 87 || reason == "" {
		t.Fatalf("score=%d reason=%q", score, reason)
	}
	if strings.Contains(string(requestBody), "account_id") || strings.Contains(string(requestBody), "email") || strings.Contains(string(requestBody), "companion-") {
		t.Fatalf("companion scorer payload contains identity data: %s", requestBody)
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

func TestGeminiClientRetries429WithBackoff(t *testing.T) {
	var attempts atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		if attempts.Add(1) <= 2 {
			http.Error(w, "rate limited", http.StatusTooManyRequests)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"candidates":[{"content":{"parts":[{"text":"{\"candidates\":[{\"place_id\":\"p01\",\"score\":9,\"reason\":\"ok\"}]}"}]}}],"usageMetadata":{"promptTokenCount":50,"candidatesTokenCount":10}}`))
	}))
	defer srv.Close()

	var backoffCalls []int
	client, err := NewGeminiClient(GeminiConfig{
		APIKey:     "test-key",
		Model:      DefaultGeminiModel,
		BaseURL:    srv.URL,
		Client:     srv.Client(),
		MaxRetries: 3,
		Backoff: func(attempt int) time.Duration {
			backoffCalls = append(backoffCalls, attempt)
			return time.Millisecond
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	out, _, err := client.ScoreCandidates(context.Background(), CandidatePrompt{})
	if err != nil {
		t.Fatalf("expected retry to succeed, got %v", err)
	}
	if attempts.Load() != 3 || len(backoffCalls) != 2 || len(out.Candidates) != 1 {
		t.Fatalf("attempts=%d backoffCalls=%v candidates=%+v", attempts.Load(), backoffCalls, out.Candidates)
	}
}

func TestParseRetryAfterAndSanitizedStatus(t *testing.T) {
	if got := parseRetryAfter("5", 20*time.Second); got != 5*time.Second {
		t.Fatalf("parseRetryAfter(5) = %v, want 5s", got)
	}
	if got := parseRetryAfter("120", 20*time.Second); got != 20*time.Second {
		t.Fatalf("parseRetryAfter(120) = %v, want clamped 20s", got)
	}
	if got := parseRetryAfter("invalid", 20*time.Second); got != 0 {
		t.Fatalf("parseRetryAfter(invalid) = %v, want 0", got)
	}
	if got := sanitizeGeminiErrorStatus([]byte(`{"error":{"status":"RESOURCE_EXHAUSTED","message":"secret-key"}}`)); got != "RESOURCE_EXHAUSTED" {
		t.Fatalf("sanitizeGeminiErrorStatus = %q, want RESOURCE_EXHAUSTED", got)
	}
	if got := sanitizeGeminiErrorStatus([]byte(`{"error":{"status":"bad key leak"}}`)); got != "" {
		t.Fatalf("sanitizeGeminiErrorStatus should reject non-enum status, got %q", got)
	}
}

func TestGeminiFromEnvMaxRetries(t *testing.T) {
	t.Setenv("LLM_API_KEY", "test-key")
	t.Setenv("LLM_PROVIDER", "gemini")
	t.Setenv("LLM_MAX_RETRIES", "4")
	c, err := GeminiFromEnv()
	if err != nil {
		t.Fatalf("GeminiFromEnv: %v", err)
	}
	if c.maxRetries != 4 {
		t.Fatalf("maxRetries = %d, want 4", c.maxRetries)
	}

	t.Setenv("LLM_MAX_RETRIES", "99")
	if _, err := GeminiFromEnv(); err == nil {
		t.Fatal("expected error for out-of-range LLM_MAX_RETRIES")
	}
}

func TestGeminiClientFailsOverToFallbackKeyOn429(t *testing.T) {
	var seenKeys []string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		k := r.Header.Get("x-goog-api-key")
		seenKeys = append(seenKeys, k)
		if k == "key-primary" {
			http.Error(w, `{"error":{"status":"RESOURCE_EXHAUSTED"}}`, http.StatusTooManyRequests)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"candidates":[{"content":{"parts":[{"text":"{\"candidates\":[{\"place_id\":\"p01\",\"score\":9,\"reason\":\"ok\"}]}"}]}}],"usageMetadata":{"promptTokenCount":50,"candidatesTokenCount":10}}`))
	}))
	defer srv.Close()

	backoffCalled := 0
	client, err := NewGeminiClient(GeminiConfig{
		APIKey:          "key-primary",
		FallbackAPIKeys: []string{"key-fallback"},
		Model:           DefaultGeminiModel,
		BaseURL:         srv.URL,
		Client:          srv.Client(),
		MaxRetries:      3,
		Backoff: func(int) time.Duration {
			backoffCalled++
			return time.Millisecond
		},
	})
	if err != nil {
		t.Fatal(err)
	}

	// First request hits 429 on key-primary and fails over immediately without sleeping.
	if _, _, err := client.ScoreCandidates(context.Background(), CandidatePrompt{}); err != nil {
		t.Fatalf("expected failover to succeed, got %v", err)
	}
	if backoffCalled != 0 {
		t.Fatalf("expected 0 backoff sleeps on immediate key failover, got %d", backoffCalled)
	}
	// Second request stays on key-fallback without re-hitting key-primary.
	if _, _, err := client.ScoreCandidates(context.Background(), CandidatePrompt{}); err != nil {
		t.Fatalf("second request failed: %v", err)
	}
	want := []string{"key-primary", "key-fallback", "key-fallback"}
	if len(seenKeys) != len(want) {
		t.Fatalf("seenKeys = %v, want %v", seenKeys, want)
	}
	for i := range want {
		if seenKeys[i] != want[i] {
			t.Fatalf("seenKeys[%d] = %q, want %q (all=%v)", i, seenKeys[i], want[i], seenKeys)
		}
	}
}

func TestGeminiFromEnvFallbackKeys(t *testing.T) {
	t.Setenv("LLM_API_KEY", "k1")
	t.Setenv("LLM_API_KEY_FALLBACK", "k2, k1")
	t.Setenv("LLM_API_KEYS", "k3,k2")
	t.Setenv("LLM_PROVIDER", "gemini")
	c, err := GeminiFromEnv()
	if err != nil {
		t.Fatalf("GeminiFromEnv: %v", err)
	}
	want := []string{"k1", "k2", "k3"}
	if len(c.apiKeys) != len(want) {
		t.Fatalf("apiKeys = %v, want %v", c.apiKeys, want)
	}
	for i := range want {
		if c.apiKeys[i] != want[i] {
			t.Fatalf("apiKeys[%d] = %q, want %q", i, c.apiKeys[i], want[i])
		}
	}
}

func TestGeminiClientRotatesAwayFrom403Key(t *testing.T) {
	var seenKeys []string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		k := r.Header.Get("x-goog-api-key")
		seenKeys = append(seenKeys, k)
		if k == "key-broken" {
			http.Error(w, `{"error":{"status":"PERMISSION_DENIED"}}`, http.StatusForbidden)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"candidates":[{"content":{"parts":[{"text":"{\"candidates\":[{\"place_id\":\"p01\",\"score\":9,\"reason\":\"ok\"}]}"}]}}],"usageMetadata":{"promptTokenCount":50,"candidatesTokenCount":10}}`))
	}))
	defer srv.Close()

	client, err := NewGeminiClient(GeminiConfig{
		APIKey:          "key-broken",
		FallbackAPIKeys: []string{"key-good"},
		Model:           DefaultGeminiModel,
		BaseURL:         srv.URL,
		Client:          srv.Client(),
		MaxRetries:      3,
		Backoff:         func(int) time.Duration { return time.Millisecond },
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := client.ScoreCandidates(context.Background(), CandidatePrompt{}); err != nil {
		t.Fatalf("expected rotation away from 403 key to succeed, got %v", err)
	}
	if _, _, err := client.ScoreCandidates(context.Background(), CandidatePrompt{}); err != nil {
		t.Fatalf("second request failed: %v", err)
	}
	want := []string{"key-broken", "key-good", "key-good"}
	if len(seenKeys) != len(want) {
		t.Fatalf("seenKeys = %v, want %v", seenKeys, want)
	}
	for i := range want {
		if seenKeys[i] != want[i] {
			t.Fatalf("seenKeys[%d] = %q, want %q", i, seenKeys[i], want[i])
		}
	}
}
