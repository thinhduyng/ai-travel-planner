// Command agent-eval runs the bounded travel planner agent on a JSONL requests file
// using frozen weather data and emits plans.jsonl and tool-log.jsonl for data/travel-eval/eval.mjs.
package main

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/agenthttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/agentrunner"
	"github.com/thinhduyng/ai-travel-planner/api/internal/groups"
	"github.com/thinhduyng/ai-travel-planner/api/internal/places"
	"github.com/thinhduyng/ai-travel-planner/api/internal/planvalidation"
	"github.com/thinhduyng/ai-travel-planner/api/internal/spending"
	"github.com/thinhduyng/ai-travel-planner/api/internal/weather"
)

var vietnamLoc = time.FixedZone("ICT", 7*60*60)

type evalRequest struct {
	ID            string              `json:"id"`
	AsOf          string              `json:"asOf"`
	Dates         []string            `json:"dates"`
	Hours         evalHours           `json:"hours"`
	StartingPoint string              `json:"startingPoint"`
	Budget        evalBudget          `json:"budget"`
	Interests     map[string][]string `json:"interests"`
}

type evalHours struct {
	From string `json:"from"`
	To   string `json:"to"`
}

type evalBudget struct {
	Kind    string       `json:"kind"`
	Amount  int64        `json:"amount"`
	Total   int64        `json:"total"`
	Members []evalMember `json:"members"`
}

type evalMember struct {
	ID  string `json:"id"`
	Cap *int64 `json:"cap"`
}

type planLine struct {
	RequestID     string                 `json:"requestId"`
	Stops         []agentrunner.EvalStop `json:"stops"`
	PerPersonCost map[string]int64       `json:"perPersonCost"`
	ToolCalls     int                    `json:"toolCalls"`
	Seconds       float64                `json:"seconds"`
}

type toolLogLine struct {
	RequestID string `json:"requestId"`
	Seq       int    `json:"seq"`
	Tool      string `json:"tool"`
	Args      any    `json:"args"`
}

type runConfig struct {
	dataDir      string
	requestsPath string
	plansPath    string
	toolsPath    string
	model        agentrunner.Model
	modelName    string
	delay        time.Duration
}

type runSummary struct {
	Requests  int
	Failed    int
	ToolCalls int
	Usage     agentrunner.Usage
	Elapsed   time.Duration
}

func main() {
	dataDir := flag.String("data", "", "path to shared place data directory containing places.json, menu_items.json, travel_time_matrix.json, and weather.json")
	requestsPath := flag.String("requests", "", "path to input requests.jsonl")
	plansPath := flag.String("plans", "", "path to output plans.jsonl")
	toolsPath := flag.String("tools", "", "path to output tool-log.jsonl")
	useFake := flag.Bool("fake", false, "use deterministic offline fake model instead of Gemini")
	delay := flag.Duration("delay", 0, "optional pause between requests to respect provider RPM limits (e.g. 4s)")
	flag.Parse()

	if *dataDir == "" || *requestsPath == "" || *plansPath == "" || *toolsPath == "" {
		fmt.Fprintln(os.Stderr, "usage: agent-eval --data <dir> --requests <file> --plans <file> --tools <file> [--fake]")
		os.Exit(2)
	}

	var model agentrunner.Model
	modelName := "fake"
	if *useFake {
		model = offlineFakeModel{}
	} else {
		client, err := agentrunner.GeminiFromEnv()
		if err != nil {
			fmt.Fprintf(os.Stderr, "configure Gemini: %v\n", err)
			os.Exit(1)
		}
		if client == nil {
			fmt.Fprintln(os.Stderr, "LLM_API_KEY must be set (or pass --fake for offline testing)")
			os.Exit(1)
		}
		model = client
		modelName = client.ModelName()
	}

	summary, err := runEval(context.Background(), runConfig{
		dataDir:      *dataDir,
		requestsPath: *requestsPath,
		plansPath:    *plansPath,
		toolsPath:    *toolsPath,
		model:        model,
		modelName:    modelName,
		delay:        *delay,
	})
	if err != nil {
		fmt.Fprintf(os.Stderr, "eval failed: %v\n", err)
		os.Exit(1)
	}
	fmt.Fprintf(
		os.Stderr,
		"agent-eval complete: model=%s requests=%d failed=%d toolCalls=%d promptTokens=%d candidateTokens=%d elapsed=%.2fs\n",
		modelName, summary.Requests, summary.Failed, summary.ToolCalls, summary.Usage.PromptTokens, summary.Usage.CandidatesTokens, summary.Elapsed.Seconds(),
	)
}

func runEval(ctx context.Context, cfg runConfig) (runSummary, error) {
	started := time.Now()
	catalog, err := places.Load(cfg.dataDir)
	if err != nil {
		return runSummary{}, fmt.Errorf("load catalog: %w", err)
	}
	matrix, err := places.LoadTravelMatrix(cfg.dataDir)
	if err != nil {
		return runSummary{}, fmt.Errorf("load travel matrix: %w", err)
	}
	fullWeather, err := weather.LoadFile(filepath.Join(cfg.dataDir, "weather.json"))
	if err != nil {
		return runSummary{}, fmt.Errorf("load frozen weather.json: %w", err)
	}
	requests, err := loadRequests(cfg.requestsPath)
	if err != nil {
		return runSummary{}, fmt.Errorf("load requests: %w", err)
	}

	if err := os.MkdirAll(filepath.Dir(cfg.plansPath), 0o750); err != nil {
		return runSummary{}, fmt.Errorf("create plans directory: %w", err)
	}
	if err := os.MkdirAll(filepath.Dir(cfg.toolsPath), 0o750); err != nil {
		return runSummary{}, fmt.Errorf("create tools directory: %w", err)
	}
	plansFile, err := os.Create(cfg.plansPath)
	if err != nil {
		return runSummary{}, fmt.Errorf("create plans file: %w", err)
	}
	defer func() { _ = plansFile.Close() }()
	toolsFile, err := os.Create(cfg.toolsPath)
	if err != nil {
		return runSummary{}, fmt.Errorf("create tools file: %w", err)
	}
	defer func() { _ = toolsFile.Close() }()

	plansEnc := json.NewEncoder(plansFile)
	toolsEnc := json.NewEncoder(toolsFile)
	runner := agentrunner.New(cfg.model)

	var summary runSummary
	for idx, req := range requests {
		if idx > 0 && cfg.delay > 0 {
			select {
			case <-ctx.Done():
				return summary, ctx.Err()
			case <-time.After(cfg.delay):
			}
		}
		candRun, group, err := buildRequestContext(req)
		if err != nil {
			return summary, fmt.Errorf("request %s: %w", req.ID, err)
		}
		asOfTime, slicedForecast, err := sliceForecast(fullWeather, req.AsOf)
		if err != nil {
			return summary, fmt.Errorf("request %s weather slice: %w", req.ID, err)
		}
		validator := &planvalidation.Service{
			Catalog: catalog,
			Matrix:  matrix,
			Weather: func(context.Context, string) (weather.Forecast, error) {
				return slicedForecast, nil
			},
			Now: func() time.Time { return asOfTime },
		}
		tools := &evalTools{
			catalog:   catalog,
			matrix:    matrix,
			validator: validator,
			forecast:  slicedForecast,
			group:     group,
			interests: req.Interests,
		}

		outcome, err := runner.PlanRequest(ctx, candRun, tools)
		if err != nil {
			// One failed request must not cost the plans of all the others: log it and go on.
			// The eval counts it as a missing plan.
			fmt.Fprintf(os.Stderr, "request %s: no plan: %v\n", req.ID, err)
			summary.Failed++
			summary.Usage.Add(outcome.Meta.Usage)
			continue
		}

		perPerson := outcome.MemberVND
		if len(perPerson) != len(group.Members) {
			if costRes, cErr := tools.ComputeCost(ctx, outcome.Stops); cErr == nil && len(costRes.MemberVND) == len(group.Members) {
				perPerson = costRes.MemberVND
			}
		}
		if perPerson == nil {
			perPerson = make(map[string]int64, len(group.Members))
		}
		for memberID := range group.Members {
			if _, ok := perPerson[memberID]; !ok {
				perPerson[memberID] = 0
			}
		}

		sec := math.Round(outcome.Meta.Elapsed.Seconds()*100) / 100
		if err := plansEnc.Encode(planLine{
			RequestID:     req.ID,
			Stops:         outcome.EvalStops,
			PerPersonCost: perPerson,
			ToolCalls:     len(outcome.Meta.ToolLog),
			Seconds:       sec,
		}); err != nil {
			return summary, fmt.Errorf("write plan %s: %w", req.ID, err)
		}
		for _, entry := range outcome.Meta.ToolLog {
			if err := toolsEnc.Encode(toolLogLine{
				RequestID: req.ID,
				Seq:       entry.Seq,
				Tool:      entry.Tool,
				Args:      entry.Args,
			}); err != nil {
				return summary, fmt.Errorf("write tool log %s: %w", req.ID, err)
			}
		}
		summary.Requests++
		summary.ToolCalls += len(outcome.Meta.ToolLog)
		summary.Usage.Add(outcome.Meta.Usage)
	}
	summary.Elapsed = time.Since(started)
	return summary, nil
}

func loadRequests(path string) ([]evalRequest, error) {
	f, err := os.Open(path) // #nosec G304 -- CLI flag chosen by operator
	if err != nil {
		return nil, err
	}
	defer func() { _ = f.Close() }()

	var out []evalRequest
	scanner := bufio.NewScanner(f)
	scanner.Buffer(make([]byte, 64*1024), 1024*1024)
	lineNo := 0
	for scanner.Scan() {
		lineNo++
		text := strings.TrimSpace(strings.TrimPrefix(scanner.Text(), "\ufeff"))
		if text == "" {
			continue
		}
		var req evalRequest
		if err := json.Unmarshal([]byte(text), &req); err != nil {
			return nil, fmt.Errorf("line %d: %w", lineNo, err)
		}
		if req.ID == "" {
			return nil, fmt.Errorf("line %d: missing request id", lineNo)
		}
		out = append(out, req)
	}
	if err := scanner.Err(); err != nil {
		return nil, err
	}
	if len(out) == 0 {
		return nil, errors.New("no requests found")
	}
	return out, nil
}

func buildRequestContext(req evalRequest) (agenthttp.CandidateRun, groups.Group, error) {
	trip := agenthttp.TripRequest{
		Dates:        append([]string(nil), req.Dates...),
		DailyStart:   req.Hours.From,
		DailyEnd:     req.Hours.To,
		StartPlaceID: req.StartingPoint,
	}
	var group groups.Group
	var participants []agenthttp.Participant
	switch req.Budget.Kind {
	case "individual":
		amount := req.Budget.Amount
		group = groups.Group{
			CapVND:  amount,
			Members: map[string]*int64{"me": &amount},
		}
		participants = []agenthttp.Participant{{Alias: "me", CapVND: &amount}}
	case "group":
		group = groups.Group{
			CapVND:  req.Budget.Total,
			Members: make(map[string]*int64, len(req.Budget.Members)),
		}
		participants = make([]agenthttp.Participant, 0, len(req.Budget.Members))
		for _, m := range req.Budget.Members {
			var capCopy *int64
			if m.Cap != nil {
				v := *m.Cap
				capCopy = &v
			}
			group.Members[m.ID] = capCopy
			participants = append(participants, agenthttp.Participant{Alias: m.ID, CapVND: capCopy})
		}
	default:
		return agenthttp.CandidateRun{}, groups.Group{}, fmt.Errorf("unsupported budget kind %q", req.Budget.Kind)
	}
	return agenthttp.CandidateRun{
		Trip:  trip,
		Group: agenthttp.GroupContext{CapVND: group.CapVND, Participants: participants},
	}, group, nil
}

// sliceForecast aligns the frozen weather file to the 7-day forecast window starting at req.asOf (ICT).
func sliceForecast(full weather.Forecast, asOfDate string) (time.Time, weather.Forecast, error) {
	asOfICT, err := time.ParseInLocation("2006-01-02", asOfDate, vietnamLoc)
	if err != nil {
		return time.Time{}, weather.Forecast{}, err
	}
	startUTC := asOfICT.UTC()
	endUTC := startUTC.Add(7 * 24 * time.Hour)
	hours := make([]weather.Hour, 0, 7*24)
	for _, h := range full.Hours {
		if !h.Start.Before(startUTC) && h.Start.Before(endUTC) {
			hours = append(hours, h)
		}
	}
	return asOfICT, weather.Forecast{AsOf: startUTC, Hours: hours}, nil
}

type evalTools struct {
	catalog   *places.Catalog
	matrix    *places.TravelMatrix
	validator *planvalidation.Service
	forecast  weather.Forecast
	group     groups.Group
	interests map[string][]string
}

func (t *evalTools) GetProfile(_ context.Context, alias string) (agenthttp.Profile, error) {
	if _, ok := t.group.Members[alias]; !ok {
		return agenthttp.Profile{}, agenthttp.ErrUnknownParticipant
	}
	list := t.interests[alias]
	if list == nil {
		list = []string{}
	}
	return agenthttp.Profile{Interests: append([]string(nil), list...)}, nil
}

func (t *evalTools) SearchPlaces(_ context.Context, filter places.Filter) ([]places.Place, error) {
	return t.catalog.Candidates(filter), nil
}

func (t *evalTools) GetMenu(_ context.Context, placeID string) ([]places.MenuItem, error) {
	if _, ok := t.catalog.Place(placeID); !ok {
		return nil, agenthttp.ErrToolUnavailable
	}
	items, ok := t.catalog.Menu(placeID)
	if !ok {
		return []places.MenuItem{}, nil
	}
	return items, nil
}

func (t *evalTools) GetTravelTime(_ context.Context, from, to string) (agenthttp.TravelTime, error) {
	mins, dist, ok := t.matrix.Lookup(from, to)
	if !ok {
		return agenthttp.TravelTime{}, agenthttp.ErrToolUnavailable
	}
	return agenthttp.TravelTime{Minutes: mins, DistanceM: dist}, nil
}

func (t *evalTools) GetWeather(_ context.Context, _ string) (weather.Forecast, error) {
	return t.forecast, nil
}

func (t *evalTools) ComputeCost(_ context.Context, stops []agenthttp.Stop) (agenthttp.CostResult, error) {
	members := make(map[string]*int64, len(t.group.Members))
	for id := range t.group.Members {
		members[id] = nil
	}
	selections := make([]spending.Selection, 0)
	for _, stop := range stops {
		for _, sel := range stop.Selections {
			selections = append(selections, spending.Selection{
				MemberID: sel.ParticipantAlias,
				PlaceID:  stop.PlaceID,
				ItemID:   sel.ItemID,
				Quantity: sel.Quantity,
			})
		}
	}
	res, err := spending.Calculate(t.catalog, nil, members, selections)
	if err != nil {
		return agenthttp.CostResult{}, agenthttp.ErrToolUnavailable
	}
	return agenthttp.CostResult{MemberVND: res.MemberVND, TotalVND: res.TotalVND}, nil
}

func (t *evalTools) ValidatePlan(ctx context.Context, stops []agenthttp.Stop) (planvalidation.Result, error) {
	converted := make([]planvalidation.Stop, len(stops))
	for i, s := range stops {
		sels := make([]planvalidation.Selection, len(s.Selections))
		for j, sel := range s.Selections {
			sels[j] = planvalidation.Selection{
				MemberID: sel.ParticipantAlias,
				ItemID:   sel.ItemID,
				Quantity: sel.Quantity,
			}
		}
		converted[i] = planvalidation.Stop{
			PlaceID:    s.PlaceID,
			Start:      s.Start,
			End:        s.End,
			Selections: sels,
		}
	}
	return t.validator.Validate(ctx, t.group, converted, nil, nil), nil
}

// offlineFakeModel provides a deterministic zero-network model for CLI tests.
type offlineFakeModel struct{}

func (offlineFakeModel) ScoreCandidates(_ context.Context, prompt agentrunner.CandidatePrompt) (agentrunner.CandidateOutput, agentrunner.Usage, error) {
	out := make([]agentrunner.CandidateScore, 0, len(prompt.Places))
	for i, p := range prompt.Places {
		score := 10.0 - float64(i)*0.1
		if score < 1 {
			score = 1
		}
		out = append(out, agentrunner.CandidateScore{
			PlaceID: p.ID,
			Score:   score,
			Reason:  "eligible place matching trip window",
		})
	}
	return agentrunner.CandidateOutput{Candidates: out}, agentrunner.Usage{}, nil
}

func (offlineFakeModel) ProposeSchedule(_ context.Context, prompt agentrunner.SchedulePrompt) (agentrunner.ScheduleOutput, agentrunner.Usage, error) {
	return buildDeterministicSchedule(prompt), agentrunner.Usage{}, nil
}

func (offlineFakeModel) RepairSchedule(_ context.Context, prompt agentrunner.RepairPrompt) (agentrunner.ScheduleOutput, agentrunner.Usage, error) {
	return buildDeterministicSchedule(prompt.Schedule), agentrunner.Usage{}, nil
}

func buildDeterministicSchedule(prompt agentrunner.SchedulePrompt) agentrunner.ScheduleOutput {
	travel := make(map[[2]string]int, len(prompt.Travel))
	for _, e := range prompt.Travel {
		travel[[2]string{e.From, e.To}] = e.Minutes
	}
	rainy := make(map[string]map[int]bool, len(prompt.Weather))
	for _, w := range prompt.Weather {
		m := make(map[int]bool, len(w.RainyHours))
		for _, h := range w.RainyHours {
			m[h] = true
		}
		rainy[w.Date] = m
	}

	dailyStartMin := clockToMin(prompt.Trip.DailyStart)
	dailyEndMin := clockToMin(prompt.Trip.DailyEnd)

	stops := make([]agentrunner.ProposedStop, 0, len(prompt.Trip.Dates))
	for dayIdx, dateStr := range prompt.Trip.Dates {
		day, err := time.Parse("2006-01-02", dateStr)
		if err != nil {
			continue
		}
		wd := strings.ToLower(day.Weekday().String()[:3])
		for i := range prompt.Candidates {
			p := prompt.Candidates[(dayIdx+i)%len(prompt.Candidates)]
			items := prompt.Menus[p.ID]
			if len(items) == 0 {
				continue
			}
			off := travel[[2]string{prompt.Trip.StartPlaceID, p.ID}]
			if p.ID == prompt.Trip.StartPlaceID {
				off = 0
			}
			sMin, eMin, ok := findSafeSlot(p, wd, dailyStartMin+off, dailyEndMin, rainy[dateStr])
			if !ok {
				continue
			}
			chosen := cheapestItem(p.TicketPriceVND > 0, items)
			sels := make([]agentrunner.ProposedSelection, 0, len(prompt.Participants))
			for _, part := range prompt.Participants {
				sels = append(sels, agentrunner.ProposedSelection{
					ParticipantAlias: part.Alias,
					ItemID:           chosen.ItemID,
					Quantity:         1,
				})
			}
			stops = append(stops, agentrunner.ProposedStop{
				Date:       dateStr,
				PlaceID:    p.ID,
				Start:      minToClock(sMin),
				End:        minToClock(eMin),
				Selections: sels,
			})
			break
		}
	}
	return agentrunner.ScheduleOutput{Stops: stops}
}

func findSafeSlot(p agentrunner.PlaceSummary, weekday string, earliest, latest int, rainyHours map[int]bool) (int, int, bool) {
	for _, iv := range p.OpeningHours[weekday] {
		o := clockToMin(iv[0])
		c := clockToMin(iv[1])
		if c > 1440 {
			c = 1440
		}
		s := o
		if earliest > s {
			s = earliest
		}
		e := c
		if latest < e {
			e = latest
		}
		if e-s < 30 {
			continue
		}
		if e-s > 60 {
			e = s + 60
		}
		if p.IndoorOutdoor != "indoor" {
			wet := false
			for h := s / 60; h < (e+59)/60; h++ {
				if rainyHours[h] {
					wet = true
					break
				}
			}
			if wet {
				continue
			}
		}
		return s, e, true
	}
	return 0, 0, false
}

func cheapestItem(needTicket bool, items []agentrunner.MenuItemSummary) agentrunner.MenuItemSummary {
	best := items[0]
	found := false
	for _, it := range items {
		if needTicket && it.Kind != "ticket" {
			continue
		}
		if !found || it.PriceVND < best.PriceVND {
			best = it
			found = true
		}
	}
	return best
}

func clockToMin(s string) int {
	if len(s) != 5 || s[2] != ':' {
		return 0
	}
	return (int(s[0]-'0')*10+int(s[1]-'0'))*60 + int(s[3]-'0')*10 + int(s[4]-'0')
}

func minToClock(m int) string {
	return fmt.Sprintf("%02d:%02d", m/60, m%60)
}
