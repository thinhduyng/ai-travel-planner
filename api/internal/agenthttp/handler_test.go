package agenthttp

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/thinhduyng/ai-travel-planner/api/internal/authhttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/drafts"
	"github.com/thinhduyng/ai-travel-planner/api/internal/groups"
	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
	"github.com/thinhduyng/ai-travel-planner/api/internal/planvalidation"
	"github.com/thinhduyng/ai-travel-planner/api/internal/profiles"
	"github.com/thinhduyng/ai-travel-planner/api/internal/sessions"
	"github.com/thinhduyng/ai-travel-planner/api/internal/spending"
)

type agentGroups struct {
	group groups.Group
	err   error
	actor string
}

func (s *agentGroups) Get(_ context.Context, _, actor string) (groups.Group, error) {
	s.actor = actor
	return s.group, s.err
}

type agentDrafts struct {
	draft      drafts.Draft
	createdBy  string
	updatedBy  string
	candidates []string
	stops      []planvalidation.Stop
	updateErr  error
}

func (s *agentDrafts) Create(_ context.Context, id, groupID, actor string, candidates []string) (drafts.Draft, error) {
	s.createdBy = actor
	s.candidates = append([]string(nil), candidates...)
	s.draft = drafts.Draft{ID: id, GroupID: groupID, OwnerID: actor, State: "candidates_pending", Version: 1, Candidates: candidates}
	return s.draft, nil
}

func (s *agentDrafts) Get(_ context.Context, _, actor string) (drafts.Draft, error) {
	if actor != s.draft.OwnerID {
		return drafts.Draft{}, drafts.ErrNotFound
	}
	return s.draft, nil
}

func (s *agentDrafts) Update(_ context.Context, _, actor string, version int64, stops []planvalidation.Stop) (drafts.Draft, error) {
	s.updatedBy = actor
	if s.updateErr != nil {
		return drafts.Draft{}, s.updateErr
	}
	if actor != s.draft.OwnerID {
		return drafts.Draft{}, drafts.ErrNotFound
	}
	if version != s.draft.Version || s.draft.State != "schedule_pending" {
		return drafts.Draft{}, drafts.ErrConflict
	}
	s.stops = append([]planvalidation.Stop(nil), stops...)
	s.draft.Stops = stops
	s.draft.State = "review"
	s.draft.Version++
	return s.draft, nil
}

type agentProfiles map[string]profiles.Profile

func (p agentProfiles) Get(_ context.Context, id string) (profiles.Profile, error) {
	profile, ok := p[id]
	if !ok {
		return profiles.Profile{ID: id, Interests: []string{}}, nil
	}
	return profile, nil
}

type agentMatrix struct{}

func (agentMatrix) Lookup(string, string) (int, int, bool) { return 10, 5000, true }

type agentRunner struct {
	candidates []string
	stops      []Stop
	onPropose  func(context.Context, CandidateRun, Tools)
	onGenerate func(context.Context, ScheduleRun, Tools)
	proposed   int
	generated  int
}

func (r *agentRunner) ProposeCandidates(ctx context.Context, run CandidateRun, tools Tools) ([]string, error) {
	r.proposed++
	if r.onPropose != nil {
		r.onPropose(ctx, run, tools)
	}
	return append([]string(nil), r.candidates...), nil
}

func (r *agentRunner) GenerateSchedule(ctx context.Context, run ScheduleRun, tools Tools) ([]Stop, error) {
	r.generated++
	if r.onGenerate != nil {
		r.onGenerate(ctx, run, tools)
	}
	return append([]Stop(nil), r.stops...), nil
}

type agentVerifier struct{}

func (agentVerifier) Verify(context.Context, string, string) (string, error) {
	return "", errors.New("not used")
}

func authenticatedAgentCall(t *testing.T, handler http.HandlerFunc, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	store := sessions.New(time.Now)
	auth, err := authhttp.New(agentVerifier{}, store, "https://example.test", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	value, err := store.Issue("account-owner", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(method, "https://example.test"+path, strings.NewReader(body))
	request.Header.Set("Origin", "https://example.test")
	if strings.Contains(path, "/groups/") {
		request.SetPathValue("group_id", "group-1")
	}
	if strings.Contains(path, "/drafts/") {
		request.SetPathValue("draft_id", "draft-1")
	}
	request.AddCookie(&http.Cookie{Name: "__Host-session", Value: value})
	recorder := httptest.NewRecorder()
	auth.Require(handler).ServeHTTP(recorder, request)
	return recorder
}

func agentFixture(runner Runner) (*Handler, *agentGroups, *agentDrafts) {
	placesList := make([]places.Place, 8)
	candidateIDs := make([]string, 8)
	placeMap := map[string]places.Place{"start": {ID: "start"}}
	for i := range placesList {
		id := "place-" + string(rune('1'+i))
		placesList[i] = places.Place{ID: id}
		candidateIDs[i] = id
		placeMap[id] = places.Place{ID: id}
	}
	catalog := toolCatalog{places: placeMap, candidates: placesList}
	group := groups.Group{CapVND: 50000, Members: map[string]*int64{"account-owner": nil, "account-member": nil}}
	groupStore := &agentGroups{group: group}
	draftStore := &agentDrafts{draft: drafts.Draft{
		ID: "draft-1", GroupID: "group-1", OwnerID: "account-owner", State: "schedule_pending",
		Version: 4, Candidates: candidateIDs, Pinned: []string{}, Removed: []string{},
	}}
	calculator := func(_ map[string]*int64, selections []spending.Selection) (spending.Result, error) {
		memberVND := make(map[string]int64)
		for _, selection := range selections {
			memberVND[selection.MemberID] += selection.Quantity * 100
		}
		var total int64
		for _, amount := range memberVND {
			total += amount
		}
		return spending.Result{MemberVND: memberVND, TotalVND: total}, nil
	}
	handler := NewHandler(
		groupStore, draftStore,
		agentProfiles{
			"account-owner":  {ID: "account-owner", Interests: []string{"history"}},
			"account-member": {ID: "account-member", Interests: []string{"history"}},
		},
		catalog, agentMatrix{}, &toolValidator{}, nil, calculator, runner,
	)
	return handler, groupStore, draftStore
}

func TestCreateCandidatesEmitsPrivacySafeTelemetry(t *testing.T) {
	runner := &observedAgentRunner{agentRunner: &agentRunner{}}
	runner.candidates = []string{"place-1", "place-2", "place-3", "place-4", "place-5", "place-6", "place-7", "place-8"}
	handler, _, _ := agentFixture(runner)
	sink := &telemetryEvents{}
	handler.telemetry = sink

	response := authenticatedAgentCall(t, handler.Candidates, http.MethodPost, "/v1/groups/group-1/agent/candidates", `{"trip":{"dates":["2030-07-01"],"daily_start":"08:00","daily_end":"21:00","start_place_id":"start"}}`)
	if response.Code != http.StatusCreated {
		t.Fatalf("candidate status = %d: %s", response.Code, response.Body.String())
	}
	if response.Header().Get("X-Run-ID") == "" {
		t.Fatal("missing opaque run ID")
	}
	if len(sink.events) != 2 {
		t.Fatalf("telemetry events = %d, want start and finish", len(sink.events))
	}
	start, finish := sink.events[0], sink.events[1]
	if start.Event != "agent_run_started" || finish.Event != "agent_run_finished" {
		t.Fatalf("unexpected lifecycle events: %#v", sink.events)
	}
	if start.RunID == "" || start.RunID != finish.RunID || start.RunID != response.Header().Get("X-Run-ID") || finish.Operation != "candidates" || finish.Status != "success" {
		t.Fatalf("unexpected telemetry events: %#v", sink.events)
	}
}

func TestCreateCandidatesUsesOpaqueParticipantAliases(t *testing.T) {
	runner := &agentRunner{}
	handler, groupStore, draftStore := agentFixture(runner)
	runner.candidates = []string{"place-1", "place-2", "place-3", "place-4", "place-5", "place-6", "place-7", "place-8"}
	runner.onPropose = func(ctx context.Context, run CandidateRun, tools Tools) {
		if len(run.Group.Participants) != 2 {
			t.Errorf("participants = %#v", run.Group.Participants)
		}
		for _, participant := range run.Group.Participants {
			if participant.Alias == "account-owner" || participant.Alias == "account-member" {
				t.Errorf("participant ID was not obfuscated: %#v", participant)
			}
		}
		alias := run.Group.Participants[0].Alias
		profile, err := tools.GetProfile(ctx, alias)
		if err != nil || len(profile.Interests) != 1 || profile.Interests[0] != "history" {
			t.Errorf("get_profile(%q) = %#v, %v", alias, profile, err)
		}
	}

	response := authenticatedAgentCall(t, handler.Candidates, http.MethodPost, "/v1/groups/group-1/agent/candidates", `{"trip":{"dates":["2030-07-01"],"daily_start":"08:00","daily_end":"21:00","start_place_id":"start"}}`)
	if response.Code != http.StatusCreated {
		t.Fatalf("candidate status = %d: %s", response.Code, response.Body.String())
	}
	if response.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("candidate draft response is cacheable")
	}
	if groupStore.actor != "account-owner" || draftStore.createdBy != "account-owner" {
		t.Fatalf("trusted actor not used: group=%q draft=%q", groupStore.actor, draftStore.createdBy)
	}
	if !reflect.DeepEqual(draftStore.candidates, runner.candidates) || runner.proposed != 1 {
		t.Fatalf("candidate creation: candidates=%#v runner calls=%d", draftStore.candidates, runner.proposed)
	}
}

func TestCreateCandidatesRejectsRunnerOutputOutsideEligibleSet(t *testing.T) {
	tests := []struct {
		name       string
		candidates []string
	}{
		{name: "too few", candidates: []string{"place-1"}},
		{name: "unknown place", candidates: []string{"place-1", "place-2", "place-3", "place-4", "place-5", "place-6", "place-7", "external"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			runner := &agentRunner{candidates: tt.candidates}
			handler, _, draftStore := agentFixture(runner)
			response := authenticatedAgentCall(t, handler.Candidates, http.MethodPost, "/v1/groups/group-1/agent/candidates", `{"trip":{"dates":["2030-07-01"],"daily_start":"08:00","daily_end":"21:00","start_place_id":"start"}}`)
			if response.Code != http.StatusBadGateway {
				t.Fatalf("candidate status = %d, want 502: %s", response.Code, response.Body.String())
			}
			if draftStore.createdBy != "" {
				t.Fatal("draft created from invalid candidate output")
			}
		})
	}
}

func TestGenerateScheduleMapsAliasesAndUpdatesPrivateDraft(t *testing.T) {
	runner := &agentRunner{}
	handler, _, draftStore := agentFixture(runner)
	runner.stops = []Stop{{
		PlaceID: "place-1",
		Start:   time.Date(2030, 7, 1, 9, 0, 0, 0, time.UTC),
		End:     time.Date(2030, 7, 1, 10, 0, 0, 0, time.UTC),
		Selections: []Selection{
			{ParticipantAlias: "invalid-until-runner", ItemID: "meal", Quantity: 1},
		},
	}}
	runner.onGenerate = func(_ context.Context, run ScheduleRun, _ Tools) {
		runner.stops[0].Selections[0].ParticipantAlias = run.Group.Participants[0].Alias
	}
	response := authenticatedAgentCall(t, handler.GenerateSchedule, http.MethodPost, "/v1/drafts/draft-1/agent/schedule", `{"version":4,"trip":{"dates":["2030-07-01"],"daily_start":"08:00","daily_end":"21:00","start_place_id":"start"}}`)
	if response.Code != http.StatusOK {
		t.Fatalf("schedule status = %d: %s", response.Code, response.Body.String())
	}
	if response.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("private schedule response is cacheable")
	}
	if draftStore.updatedBy != "account-owner" || len(draftStore.stops) != 1 {
		t.Fatalf("draft update actor/stops = %q %#v", draftStore.updatedBy, draftStore.stops)
	}
	if got := draftStore.stops[0].Selections[0].MemberID; got != "account-owner" && got != "account-member" {
		t.Fatalf("schedule member ID = %q, want server-mapped account", got)
	}
	if draftStore.draft.State != "review" || draftStore.draft.Version != 5 || runner.generated != 1 {
		t.Fatalf("draft state/version/runner = %q/%d/%d", draftStore.draft.State, draftStore.draft.Version, runner.generated)
	}
}

func TestGenerateScheduleSerializationFailureIsVersionConflict(t *testing.T) {
	runner := &agentRunner{stops: []Stop{{
		PlaceID: "place-1",
		Start:   time.Date(2030, 7, 1, 9, 0, 0, 0, time.UTC),
		End:     time.Date(2030, 7, 1, 10, 0, 0, 0, time.UTC),
	}}}
	handler, _, draftStore := agentFixture(runner)
	draftStore.updateErr = &pgconn.PgError{Code: "40001"}
	response := authenticatedAgentCall(t, handler.GenerateSchedule, http.MethodPost, "/v1/drafts/draft-1/agent/schedule", `{"version":4,"trip":{"dates":["2030-07-01"],"daily_start":"08:00","daily_end":"21:00","start_place_id":"start"}}`)
	if response.Code != http.StatusConflict {
		t.Fatalf("schedule status = %d, want 409: %s", response.Code, response.Body.String())
	}
	if !strings.Contains(response.Body.String(), `"code":"conflict"`) || !strings.Contains(response.Body.String(), `"details":[]`) {
		t.Fatalf("unexpected conflict response: %s", response.Body.String())
	}
}

func TestGenerateScheduleRejectsUnknownAliasWithoutUpdating(t *testing.T) {
	runner := &agentRunner{stops: []Stop{{
		PlaceID: "place-1",
		Start:   time.Date(2030, 7, 1, 9, 0, 0, 0, time.UTC),
		End:     time.Date(2030, 7, 1, 10, 0, 0, 0, time.UTC),
		Selections: []Selection{
			{ParticipantAlias: "not-a-member", ItemID: "meal", Quantity: 1},
		},
	}}}
	handler, _, draftStore := agentFixture(runner)
	response := authenticatedAgentCall(t, handler.GenerateSchedule, http.MethodPost, "/v1/drafts/draft-1/agent/schedule", `{"version":4,"trip":{"dates":["2030-07-01"],"daily_start":"08:00","daily_end":"21:00","start_place_id":"start"}}`)
	if response.Code != http.StatusBadGateway {
		t.Fatalf("schedule status = %d, want 502: %s", response.Code, response.Body.String())
	}
	if len(draftStore.stops) != 0 {
		t.Fatalf("draft updated with invalid alias: %#v", draftStore.stops)
	}
}

func TestGenerateScheduleRejectsStopsOutsideTripWindow(t *testing.T) {
	tests := []struct {
		name  string
		start time.Time
		end   time.Time
	}{
		{
			name:  "outside requested date",
			start: time.Date(2030, 7, 2, 9, 0, 0, 0, time.FixedZone("ICT", 7*60*60)),
			end:   time.Date(2030, 7, 2, 10, 0, 0, 0, time.FixedZone("ICT", 7*60*60)),
		},
		{
			name:  "outside daily hours",
			start: time.Date(2030, 7, 1, 7, 59, 0, 0, time.FixedZone("ICT", 7*60*60)),
			end:   time.Date(2030, 7, 1, 9, 0, 0, 0, time.FixedZone("ICT", 7*60*60)),
		},
		{
			name:  "past daily end",
			start: time.Date(2030, 7, 1, 20, 0, 0, 0, time.FixedZone("ICT", 7*60*60)),
			end:   time.Date(2030, 7, 1, 21, 1, 0, 0, time.FixedZone("ICT", 7*60*60)),
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			runner := &agentRunner{stops: []Stop{{
				PlaceID: "place-1",
				Start:   tt.start,
				End:     tt.end,
				Selections: []Selection{
					{ParticipantAlias: "traveler-unknown", ItemID: "meal", Quantity: 1},
				},
			}}}
			runner.onGenerate = func(_ context.Context, run ScheduleRun, _ Tools) {
				runner.stops[0].Selections[0].ParticipantAlias = run.Group.Participants[0].Alias
			}
			handler, _, draftStore := agentFixture(runner)
			response := authenticatedAgentCall(t, handler.GenerateSchedule, http.MethodPost, "/v1/drafts/draft-1/agent/schedule", `{"version":4,"trip":{"dates":["2030-07-01"],"daily_start":"08:00","daily_end":"21:00","start_place_id":"start"}}`)
			if response.Code != http.StatusBadGateway {
				t.Fatalf("schedule status = %d, want 502: %s", response.Code, response.Body.String())
			}
			if len(draftStore.stops) != 0 {
				t.Fatalf("out-of-window schedule persisted: %#v", draftStore.stops)
			}
		})
	}
}

func TestAgentRoutesReturnUnavailableWhenRunnerMissing(t *testing.T) {
	handler, _, _ := agentFixture(nil)
	response := authenticatedAgentCall(t, handler.Candidates, http.MethodPost, "/v1/groups/group-1/agent/candidates", `{}`)
	if response.Code != http.StatusServiceUnavailable {
		t.Fatalf("candidate status = %d, want 503", response.Code)
	}
}

func TestGenerateScheduleRequiresConfirmedVersion(t *testing.T) {
	for _, tc := range []struct {
		name  string
		state string
		ver   int64
	}{
		{name: "review state", state: "review", ver: 4},
		{name: "stale version", state: "schedule_pending", ver: 5},
	} {
		t.Run(tc.name, func(t *testing.T) {
			runner := &agentRunner{}
			handler, _, draftStore := agentFixture(runner)
			draftStore.draft.State = tc.state
			draftStore.draft.Version = tc.ver
			response := authenticatedAgentCall(t, handler.GenerateSchedule, http.MethodPost, "/v1/drafts/draft-1/agent/schedule", `{"version":4,"trip":{"dates":["2030-07-01"],"daily_start":"08:00","daily_end":"21:00","start_place_id":"start"}}`)
			if response.Code != http.StatusConflict {
				t.Fatalf("schedule status = %d, want 409: %s", response.Code, response.Body.String())
			}
			if runner.generated != 0 || len(draftStore.stops) != 0 {
				t.Fatal("runner or draft update was reached for an unconfirmed or stale draft")
			}
		})
	}
}

func TestCreateCandidatesRequiresGroupMembership(t *testing.T) {
	runner := &agentRunner{}
	handler, groupStore, _ := agentFixture(runner)
	groupStore.err = groups.ErrForbidden
	response := authenticatedAgentCall(t, handler.Candidates, http.MethodPost, "/v1/groups/group-1/agent/candidates", `{"trip":{"dates":["2030-07-01"],"daily_start":"08:00","daily_end":"21:00","start_place_id":"start"}}`)
	if response.Code != http.StatusForbidden {
		t.Fatalf("candidate status = %d, want 403: %s", response.Code, response.Body.String())
	}
	if runner.proposed != 0 {
		t.Fatal("runner called for non-member")
	}
}

type detailedAgentRunner struct {
	*agentRunner
	warning string
}

type observedAgentRunner struct {
	*agentRunner
	meta RunMeta
}

func (r *observedAgentRunner) ProposeCandidatesObserved(ctx context.Context, run CandidateRun, tools Tools) (CandidateOutcome, RunMeta, error) {
	ids, err := r.ProposeCandidates(ctx, run, tools)
	return CandidateOutcome{Candidates: ids}, r.meta, err
}

func (r *observedAgentRunner) GenerateScheduleObserved(ctx context.Context, run ScheduleRun, tools Tools) (ScheduleOutcome, RunMeta, error) {
	stops, err := r.GenerateSchedule(ctx, run, tools)
	return ScheduleOutcome{Stops: stops}, r.meta, err
}

type telemetryEvents struct {
	events []TelemetryEvent
}

func (s *telemetryEvents) Record(_ context.Context, event TelemetryEvent) {
	s.events = append(s.events, event)
}

func (r *detailedAgentRunner) ProposeCandidatesDetailed(ctx context.Context, run CandidateRun, tools Tools) (CandidateOutcome, error) {
	ids, err := r.ProposeCandidates(ctx, run, tools)
	return CandidateOutcome{Candidates: ids, Warning: r.warning}, err
}

func (r *detailedAgentRunner) GenerateScheduleDetailed(ctx context.Context, run ScheduleRun, tools Tools) (ScheduleOutcome, error) {
	stops, err := r.GenerateSchedule(ctx, run, tools)
	return ScheduleOutcome{Stops: stops, Warning: r.warning}, err
}

func TestGenerateScheduleSurfacesLimitWarningWithoutSaving(t *testing.T) {
	loc := time.FixedZone("ICT", 7*60*60)
	base := &agentRunner{
		stops: []Stop{{
			PlaceID: "place-1",
			Start:   time.Date(2030, 7, 1, 9, 0, 0, 0, loc),
			End:     time.Date(2030, 7, 1, 10, 0, 0, 0, loc),
			Selections: []Selection{
				{ParticipantAlias: "pending", ItemID: "meal", Quantity: 1},
			},
		}},
	}
	base.onGenerate = func(_ context.Context, run ScheduleRun, _ Tools) {
		base.stops[0].Selections[0].ParticipantAlias = run.Group.Participants[0].Alias
	}
	runner := &detailedAgentRunner{
		agentRunner: base,
		warning:     "Repair limit reached (2 rounds); review highlighted issues before saving.",
	}
	handler, _, draftStore := agentFixture(runner)
	response := authenticatedAgentCall(t, handler.GenerateSchedule, http.MethodPost, "/v1/drafts/draft-1/agent/schedule", `{"version":4,"trip":{"dates":["2030-07-01"],"daily_start":"08:00","daily_end":"21:00","start_place_id":"start"}}`)
	if response.Code != http.StatusOK {
		t.Fatalf("schedule status = %d, want 200: %s", response.Code, response.Body.String())
	}
	if draftStore.draft.State != "review" {
		t.Fatalf("draft state = %q, want private review state (never saved)", draftStore.draft.State)
	}
	if !strings.Contains(response.Body.String(), `"warning":"Repair limit reached (2 rounds); review highlighted issues before saving."`) {
		t.Fatalf("expected warning in response body, got: %s", response.Body.String())
	}
}
