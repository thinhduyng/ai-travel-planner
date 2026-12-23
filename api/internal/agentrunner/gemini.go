package agentrunner

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"sync/atomic"
	"time"
)

const (
	// DefaultGeminiModel is the default active Google Gemini Flash model.
	DefaultGeminiModel = "gemini-3.5-flash-lite"
	// DefaultGeminiBaseURL is the Google Gemini Developer REST API base URL.
	DefaultGeminiBaseURL = "https://generativelanguage.googleapis.com/v1beta"
	maxGeminiBodyBytes   = 2 * 1024 * 1024
	maxRetryAfterWait    = 20 * time.Second
	maxConfiguredRetries = 6
)

// GeminiConfig configures the Google Gemini REST client.
type GeminiConfig struct {
	APIKey          string
	FallbackAPIKeys []string
	Model           string
	BaseURL         string
	Client          *http.Client
	MaxRetries      int
	Backoff         func(attempt int) time.Duration
}

// GeminiClient calls Google Gemini generateContent with strict JSON response schemas.
type GeminiClient struct {
	apiKeys    []string
	keyIdx     atomic.Uint64
	model      string
	baseURL    string
	client     *http.Client
	maxRetries int
	backoff    func(attempt int) time.Duration
}

// NewGeminiClient constructs a validated Gemini REST client.
func NewGeminiClient(cfg GeminiConfig) (*GeminiClient, error) {
	keys := collectAPIKeys(cfg.APIKey, cfg.FallbackAPIKeys...)
	if len(keys) == 0 {
		return nil, errors.New("missing Gemini API key")
	}
	model := strings.TrimSpace(cfg.Model)
	if model == "" {
		model = DefaultGeminiModel
	}
	baseURL := strings.TrimRight(strings.TrimSpace(cfg.BaseURL), "/")
	if baseURL == "" {
		baseURL = DefaultGeminiBaseURL
	}
	parsed, err := url.Parse(baseURL)
	if err != nil || (parsed.Scheme != "https" && parsed.Scheme != "http") || parsed.Host == "" {
		return nil, errors.New("invalid LLM base URL")
	}
	httpClient := cfg.Client
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 45 * time.Second}
	}
	backoff := cfg.Backoff
	if backoff == nil {
		backoff = func(attempt int) time.Duration {
			d := time.Duration(3<<uint(attempt-1)) * time.Second
			if d > maxRetryAfterWait {
				return maxRetryAfterWait
			}
			return d
		}
	}
	return &GeminiClient{
		apiKeys:    keys,
		model:      model,
		baseURL:    baseURL,
		client:     httpClient,
		maxRetries: cfg.MaxRetries,
		backoff:    backoff,
	}, nil
}

// GeminiFromEnv configures a GeminiClient from server environment variables.
// When no API key is set, it returns (nil, nil) so offline servers stay running with 503 on agent routes.
func GeminiFromEnv() (*GeminiClient, error) {
	keys := collectAPIKeys(
		os.Getenv("LLM_API_KEY"),
		os.Getenv("LLM_API_KEY_FALLBACK"),
		os.Getenv("LLM_API_KEYS"),
	)
	if len(keys) == 0 {
		return nil, nil
	}
	provider := strings.ToLower(strings.TrimSpace(os.Getenv("LLM_PROVIDER")))
	if provider != "" && provider != "gemini" {
		return nil, fmt.Errorf("unsupported LLM_PROVIDER %q", provider)
	}
	maxRetries := 3
	if raw := strings.TrimSpace(os.Getenv("LLM_MAX_RETRIES")); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 0 || n > maxConfiguredRetries {
			return nil, fmt.Errorf("invalid LLM_MAX_RETRIES %q (want 0..%d)", raw, maxConfiguredRetries)
		}
		maxRetries = n
	}
	return NewGeminiClient(GeminiConfig{
		APIKey:          keys[0],
		FallbackAPIKeys: keys[1:],
		Model:           os.Getenv("LLM_MODEL"),
		BaseURL:         os.Getenv("LLM_BASE_URL"),
		MaxRetries:      maxRetries,
	})
}

func collectAPIKeys(primary string, extra ...string) []string {
	seen := make(map[string]struct{})
	out := make([]string, 0, 1+len(extra))
	add := func(raw string) {
		for _, part := range strings.Split(raw, ",") {
			k := strings.TrimSpace(part)
			if k == "" {
				continue
			}
			if _, ok := seen[k]; ok {
				continue
			}
			seen[k] = struct{}{}
			out = append(out, k)
		}
	}
	add(primary)
	for _, e := range extra {
		add(e)
	}
	return out
}

func (g *GeminiClient) currentKey() (uint64, string) {
	idx := g.keyIdx.Load() % uint64(len(g.apiKeys))
	return idx, g.apiKeys[idx]
}

func (g *GeminiClient) advanceKey(usedIdx uint64) {
	if len(g.apiKeys) <= 1 {
		return
	}
	next := (usedIdx + 1) % uint64(len(g.apiKeys))
	g.keyIdx.CompareAndSwap(usedIdx, next)
}

// ModelName returns the configured Gemini model identifier.
func (g *GeminiClient) ModelName() string { return g.model }

// Score computes a compatibility score from two interest lists. The payload
// contains no account identifiers or contact information.
func (g *GeminiClient) Score(ctx context.Context, mine, theirs []string) (int, string, error) {
	var out struct {
		Score  int    `json:"score"`
		Reason string `json:"reason"`
	}
	_, err := g.callJSON(
		ctx,
		"You score travel compatibility from two lists of interests. Return a strict JSON object with score from 0 to 100 and a short reason. Use only the interests provided.",
		map[string]any{"first_interests": mine, "second_interests": theirs},
		map[string]any{
			"type": "OBJECT",
			"properties": map[string]any{
				"score":  map[string]any{"type": "INTEGER"},
				"reason": map[string]any{"type": "STRING"},
			},
			"required": []string{"score", "reason"},
		},
		&out,
	)
	if err != nil {
		return 0, "", err
	}
	if out.Score < 0 || out.Score > 100 || strings.TrimSpace(out.Reason) == "" {
		return 0, "", errors.New("invalid companion score")
	}
	return out.Score, strings.TrimSpace(out.Reason), nil
}

// ScoreCandidates asks Gemini to score eligible catalog places against participant interests.
func (g *GeminiClient) ScoreCandidates(ctx context.Context, prompt CandidatePrompt) (CandidateOutput, Usage, error) {
	system := "You are a Ho Chi Minh City travel planner. Score the provided catalog places from 0 to 10 against participant interests and trip hours. Use ONLY place_id values from the input. Return 8 to 12 distinct places as strict JSON."
	var out CandidateOutput
	usage, err := g.callJSON(ctx, system, prompt, candidateResponseSchema(), &out)
	return out, usage, err
}

// ProposeSchedule asks Gemini to build a concrete day-by-day schedule and menu item selection.
func (g *GeminiClient) ProposeSchedule(ctx context.Context, prompt SchedulePrompt) (ScheduleOutput, Usage, error) {
	system := "You are a Ho Chi Minh City travel planner. Build a valid schedule for EVERY date in trip.dates using ONLY the provided candidates, menus, and participant_alias values. Rules: (1) include all pinned places and exclude all removed places; (2) every stop must fit within daily_start..daily_end and one opening period for that weekday; (3) allow motorbike travel time from start_place_id starting at daily_start before the first stop of each day, and between consecutive stops; (4) never schedule outdoor or mixed places during rainy_hours (>60% rain); (5) every participant_alias must have at least one selection per stop, and places with ticket_price_vnd > 0 require a kind='ticket' item for every participant; (6) stay within lowest_personal_cap_vnd per person and group_cap_vnd total. Return strict JSON."
	var out ScheduleOutput
	usage, err := g.callJSON(ctx, system, prompt, scheduleResponseSchema(), &out)
	return out, usage, err
}

// RepairSchedule asks Gemini to fix backend validation violations in a previous schedule.
func (g *GeminiClient) RepairSchedule(ctx context.Context, prompt RepairPrompt) (ScheduleOutput, Usage, error) {
	system := "You are repairing a Ho Chi Minh City travel schedule that failed backend validation. Fix EVERY listed violation while keeping ONLY provided candidates, menu items, and participant_alias values. Include all pinned places, exclude all removed places, respect opening hours, travel gaps from start_place_id and between stops, rainy hours for outdoor/mixed stops, required ticket items, and budget caps. Return strict JSON."
	var out ScheduleOutput
	usage, err := g.callJSON(ctx, system, prompt, scheduleResponseSchema(), &out)
	return out, usage, err
}

type geminiRequest struct {
	SystemInstruction *geminiContent         `json:"systemInstruction,omitempty"`
	Contents          []geminiContent        `json:"contents"`
	GenerationConfig  geminiGenerationConfig `json:"generationConfig"`
}

type geminiContent struct {
	Role  string       `json:"role,omitempty"`
	Parts []geminiPart `json:"parts"`
}

type geminiPart struct {
	Text string `json:"text"`
}

type geminiGenerationConfig struct {
	Temperature      float64        `json:"temperature"`
	ResponseMimeType string         `json:"responseMimeType"`
	ResponseSchema   map[string]any `json:"responseSchema"`
}

type geminiResponse struct {
	Candidates []struct {
		Content struct {
			Parts []struct {
				Text string `json:"text"`
			} `json:"parts"`
		} `json:"content"`
	} `json:"candidates"`
	UsageMetadata struct {
		PromptTokenCount     int `json:"promptTokenCount"`
		CandidatesTokenCount int `json:"candidatesTokenCount"`
	} `json:"usageMetadata"`
}

func (g *GeminiClient) callJSON(ctx context.Context, system string, payload any, schema map[string]any, dst any) (Usage, error) {
	inputJSON, err := json.Marshal(payload)
	if err != nil {
		return Usage{}, errors.New("encode model input failed")
	}
	reqBody := geminiRequest{
		SystemInstruction: &geminiContent{Parts: []geminiPart{{Text: system}}},
		Contents:          []geminiContent{{Role: "user", Parts: []geminiPart{{Text: string(inputJSON)}}}},
		GenerationConfig: geminiGenerationConfig{
			Temperature:      0.2,
			ResponseMimeType: "application/json",
			ResponseSchema:   schema,
		},
	}
	encoded, err := json.Marshal(reqBody)
	if err != nil {
		return Usage{}, errors.New("encode model request failed")
	}
	endpoint := fmt.Sprintf("%s/models/%s:generateContent", g.baseURL, url.PathEscape(g.model))
	var body []byte
	var statusCode int
	var retryWait time.Duration
	var skipBackoff bool
	switchedKeys := 0
	backoffAttempt := 0
	for attempt := 0; attempt <= g.maxRetries; attempt++ {
		if attempt > 0 && !skipBackoff {
			wait := retryWait
			if wait <= 0 {
				wait = g.backoff(backoffAttempt)
			}
			select {
			case <-ctx.Done():
				return Usage{}, ctx.Err()
			case <-time.After(wait):
			}
		}
		skipBackoff = false
		keyIdx, apiKey := g.currentKey()
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(encoded))
		if err != nil {
			return Usage{}, errors.New("build model request failed")
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("x-goog-api-key", apiKey)

		resp, err := g.client.Do(req) // #nosec G704 -- URL is operator-configured Gemini endpoint, validated at startup
		if err != nil {
			if errors.Is(err, context.DeadlineExceeded) || errors.Is(ctx.Err(), context.DeadlineExceeded) {
				return Usage{}, context.DeadlineExceeded
			}
			return Usage{}, errors.New("model transport error")
		}
		statusCode = resp.StatusCode
		retryAfterHeader := resp.Header.Get("Retry-After")
		body, err = io.ReadAll(io.LimitReader(resp.Body, maxGeminiBodyBytes))
		_ = resp.Body.Close()
		if err != nil {
			return Usage{}, errors.New("read model response failed")
		}
		if statusCode == http.StatusOK {
			break
		}
		if (statusCode == http.StatusUnauthorized || statusCode == http.StatusForbidden) && len(g.apiKeys) > 1 {
			g.advanceKey(keyIdx)
			if switchedKeys < len(g.apiKeys)-1 && attempt < g.maxRetries {
				switchedKeys++
				skipBackoff = true
				retryWait = 0
				continue
			}
		}
		if (statusCode == http.StatusTooManyRequests || statusCode == http.StatusServiceUnavailable) && attempt < g.maxRetries {
			if len(g.apiKeys) > 1 && switchedKeys < len(g.apiKeys)-1 {
				g.advanceKey(keyIdx)
				switchedKeys++
				skipBackoff = true
				retryWait = 0
				continue
			}
			g.advanceKey(keyIdx)
			backoffAttempt++
			retryWait = parseRetryAfter(retryAfterHeader, maxRetryAfterWait)
			continue
		}
		if reason := sanitizeGeminiErrorStatus(body); reason != "" {
			return Usage{}, fmt.Errorf("model request failed with status %d (%s)", statusCode, reason)
		}
		return Usage{}, fmt.Errorf("model request failed with status %d", statusCode)
	}

	var parsed geminiResponse
	if err := json.Unmarshal(body, &parsed); err != nil {
		return Usage{}, errors.New("decode model envelope failed")
	}
	usage := Usage{
		PromptTokens:     parsed.UsageMetadata.PromptTokenCount,
		CandidatesTokens: parsed.UsageMetadata.CandidatesTokenCount,
	}
	if len(parsed.Candidates) == 0 || len(parsed.Candidates[0].Content.Parts) == 0 {
		return usage, ErrInvalidModelOutput
	}
	text := strings.TrimSpace(parsed.Candidates[0].Content.Parts[0].Text)
	if text == "" {
		return usage, ErrInvalidModelOutput
	}
	if err := DecodeStrictJSON([]byte(text), dst); err != nil {
		return usage, err
	}
	return usage, nil
}

func candidateResponseSchema() map[string]any {
	return map[string]any{
		"type": "OBJECT",
		"properties": map[string]any{
			"candidates": map[string]any{
				"type": "ARRAY",
				"items": map[string]any{
					"type": "OBJECT",
					"properties": map[string]any{
						"place_id": map[string]any{"type": "STRING"},
						"score":    map[string]any{"type": "NUMBER"},
						"reason":   map[string]any{"type": "STRING"},
					},
					"required": []string{"place_id", "score", "reason"},
				},
			},
		},
		"required": []string{"candidates"},
	}
}

func scheduleResponseSchema() map[string]any {
	return map[string]any{
		"type": "OBJECT",
		"properties": map[string]any{
			"stops": map[string]any{
				"type": "ARRAY",
				"items": map[string]any{
					"type": "OBJECT",
					"properties": map[string]any{
						"date":     map[string]any{"type": "STRING"},
						"place_id": map[string]any{"type": "STRING"},
						"start":    map[string]any{"type": "STRING"},
						"end":      map[string]any{"type": "STRING"},
						"selections": map[string]any{
							"type": "ARRAY",
							"items": map[string]any{
								"type": "OBJECT",
								"properties": map[string]any{
									"participant_alias": map[string]any{"type": "STRING"},
									"item_id":           map[string]any{"type": "STRING"},
									"quantity":          map[string]any{"type": "INTEGER"},
								},
								"required": []string{"participant_alias", "item_id", "quantity"},
							},
						},
					},
					"required": []string{"date", "place_id", "start", "end", "selections"},
				},
			},
		},
		"required": []string{"stops"},
	}
}

func parseRetryAfter(header string, maxWait time.Duration) time.Duration {
	raw := strings.TrimSpace(header)
	if raw == "" {
		return 0
	}
	var wait time.Duration
	if secs, err := strconv.Atoi(raw); err == nil {
		if secs <= 0 {
			return 0
		}
		wait = time.Duration(secs) * time.Second
	} else if t, err := http.ParseTime(raw); err == nil {
		wait = time.Until(t)
		if wait <= 0 {
			return 0
		}
	} else {
		return 0
	}
	if maxWait > 0 && wait > maxWait {
		return maxWait
	}
	return wait
}

func sanitizeGeminiErrorStatus(body []byte) string {
	var env struct {
		Error struct {
			Status string `json:"status"`
		} `json:"error"`
	}
	if err := json.Unmarshal(body, &env); err != nil {
		return ""
	}
	status := strings.TrimSpace(env.Error.Status)
	if status == "" || len(status) > 64 {
		return ""
	}
	for _, r := range status {
		if (r < 'A' || r > 'Z') && r != '_' {
			return ""
		}
	}
	return status
}
