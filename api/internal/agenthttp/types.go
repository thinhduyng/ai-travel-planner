package agenthttp

import (
	"context"
	"log/slog"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/drafts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/groups"
	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
	"github.com/thinhduyng/ai-travel-planner/api/internal/planvalidation"
	"github.com/thinhduyng/ai-travel-planner/api/internal/profiles"
	"github.com/thinhduyng/ai-travel-planner/api/internal/spending"
	"github.com/thinhduyng/ai-travel-planner/api/internal/weather"
)

// TripRequest contains bounded user trip constraints for one generation call.
type TripRequest struct {
	Dates        []string `json:"dates"`
	DailyStart   string   `json:"daily_start"`
	DailyEnd     string   `json:"daily_end"`
	StartPlaceID string   `json:"start_place_id"`
}

// Participant exposes a per-run opaque alias and its authorized personal cap.
type Participant struct {
	Alias  string `json:"alias"`
	CapVND *int64 `json:"cap_vnd"`
}

// GroupContext contains only group budget context and opaque participant aliases.
type GroupContext struct {
	CapVND       int64         `json:"cap_vnd"`
	Participants []Participant `json:"participants"`
}

// CandidateRun is the runner input for private candidate generation.
type CandidateRun struct {
	Trip  TripRequest  `json:"trip"`
	Group GroupContext `json:"group"`
}

// ScheduleRun is the runner input after the user confirms candidates.
type ScheduleRun struct {
	Trip       TripRequest  `json:"trip"`
	Group      GroupContext `json:"group"`
	Candidates []string     `json:"candidates"`
	Pinned     []string     `json:"pinned"`
	Removed    []string     `json:"removed"`
}

// Selection assigns a trusted menu item to an opaque participant alias.
type Selection struct {
	ParticipantAlias string `json:"participant_alias"`
	ItemID           string `json:"item_id"`
	Quantity         int64  `json:"quantity"`
}

// Stop is a schedule proposal returned by the runner.
type Stop struct {
	PlaceID    string      `json:"place_id"`
	Start      time.Time   `json:"start"`
	End        time.Time   `json:"end"`
	Selections []Selection `json:"selections"`
}

// Profile contains only model-safe preferences, never an account ID.
type Profile struct {
	Interests []string `json:"interests"`
}

// TravelTime contains trusted directed journey measurements.
type TravelTime struct {
	Minutes   int `json:"minutes"`
	DistanceM int `json:"distance_m"`
}

// CostResult contains trusted costs keyed by opaque participant alias.
type CostResult struct {
	MemberVND map[string]int64 `json:"member_vnd"`
	TotalVND  int64            `json:"total_vnd"`
}

// Tools exposes server-owned data and validation through alias-scoped methods.
type Tools interface {
	GetProfile(context.Context, string) (Profile, error)
	SearchPlaces(context.Context, places.Filter) ([]places.Place, error)
	GetMenu(context.Context, string) ([]places.MenuItem, error)
	GetTravelTime(context.Context, string, string) (TravelTime, error)
	GetWeather(context.Context, string) (weather.Forecast, error)
	ComputeCost(context.Context, []Stop) (CostResult, error)
	ValidatePlan(context.Context, []Stop) (planvalidation.Result, error)
}

// CandidateOutcome carries generated candidate place IDs and an optional user-facing limit warning.
type CandidateOutcome struct {
	Candidates []string
	Warning    string
}

// ScheduleOutcome carries generated stops and an optional user-facing limit warning.
type ScheduleOutcome struct {
	Stops   []Stop
	Warning string
}

// ToolStep records privacy-safe timing and structure validity for one tool call.
type ToolStep struct {
	Name           string
	Duration       time.Duration
	StructureValid bool
}

// RunMeta contains privacy-safe aggregate execution metadata.
type RunMeta struct {
	Model        string
	LimitHit     string
	ToolCalls    int
	ToolNames    []string
	ToolSteps    []ToolStep
	RepairRounds int
	Elapsed      time.Duration
	PromptTokens int
	OutputTokens int
}

// ObservedRunner is an optional Runner extension that returns aggregate metadata.
type ObservedRunner interface {
	ProposeCandidatesObserved(context.Context, CandidateRun, Tools) (CandidateOutcome, RunMeta, error)
	GenerateScheduleObserved(context.Context, ScheduleRun, Tools) (ScheduleOutcome, RunMeta, error)
}

// TelemetryEvent is a privacy-safe record for one agent HTTP operation.
type TelemetryEvent struct {
	Event          string
	RunID          string
	Operation      string
	Status         string
	Model          string
	Duration       time.Duration
	ToolCalls      int
	RepairRounds   int
	LimitHit       string
	PromptTokens   int
	OutputTokens   int
	CostUSD        float64
	StructureValid *bool
	ErrorClass     string
}

// TelemetrySink receives privacy-safe agent run records.
type TelemetrySink interface {
	Record(context.Context, TelemetryEvent)
}

// SlogTelemetrySink writes privacy-safe agent records to the structured logger.
type SlogTelemetrySink struct {
	Logger *slog.Logger
}

// Record emits only aggregate run metadata and a generated run ID.
func (s SlogTelemetrySink) Record(ctx context.Context, event TelemetryEvent) {
	eventName := event.Event
	if eventName == "" {
		eventName = "agent_run_finished"
	}
	s.emit(ctx, eventName, event)
}

// Runner generates candidate places and schedules using the injected tools.
type Runner interface {
	ProposeCandidates(context.Context, CandidateRun, Tools) ([]string, error)
	GenerateSchedule(context.Context, ScheduleRun, Tools) ([]Stop, error)
}

// DetailedRunner is an optional Runner extension that also returns user-facing limit warnings.
type DetailedRunner interface {
	ProposeCandidatesDetailed(context.Context, CandidateRun, Tools) (CandidateOutcome, error)
	GenerateScheduleDetailed(context.Context, ScheduleRun, Tools) (ScheduleOutcome, error)
}

// Catalog exposes trusted place and menu data needed by generation tools.
type Catalog interface {
	Candidates(places.Filter) []places.Place
	Item(string, string) (places.MenuItem, bool)
	Menu(string) ([]places.MenuItem, bool)
	Place(string) (places.Place, bool)
}

// Matrix looks up trusted directed travel measurements.
type Matrix interface {
	Lookup(string, string) (int, int, bool)
}

// Validator shares the backend's final candidate and schedule checks.
type Validator interface {
	ValidCandidate(string) bool
	Validate(context.Context, groups.Group, []planvalidation.Stop, []string, []string) planvalidation.Result
}

// GroupStore loads an authorized group snapshot for a trusted actor.
type GroupStore interface {
	Get(context.Context, string, string) (groups.Group, error)
}

// DraftStore loads and updates owner-private candidate and schedule drafts.
type DraftStore interface {
	Create(context.Context, string, string, string, []string) (drafts.Draft, error)
	Get(context.Context, string, string) (drafts.Draft, error)
	Update(context.Context, string, string, int64, []planvalidation.Stop) (drafts.Draft, error)
}

// ProfileReader loads persisted interests by a server-derived account ID.
type ProfileReader interface {
	Get(context.Context, string) (profiles.Profile, error)
}

// WeatherProvider fetches a current server-owned forecast.
type WeatherProvider func(context.Context, string) (weather.Forecast, error)

// CostCalculator calculates trusted item costs without applying cap verdicts.
type CostCalculator func(map[string]*int64, []spending.Selection) (spending.Result, error)
