package agentrunner

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/agenthttp"
	"github.com/thinhduyng/ai-travel-planner/api/internal/holidays"
)

// Usage tracks token counts reported by the model provider.
type Usage struct {
	PromptTokens     int `json:"prompt_tokens"`
	CandidatesTokens int `json:"candidates_tokens"`
}

// Add accumulates token counts from another model call.
func (u *Usage) Add(other Usage) {
	u.PromptTokens += other.PromptTokens
	u.CandidatesTokens += other.CandidatesTokens
}

// ParticipantSummary contains only an opaque alias, interests, and optional cap.
// Real account IDs, names, and emails must never appear here.
type ParticipantSummary struct {
	Alias     string   `json:"alias"`
	CapVND    *int64   `json:"cap_vnd,omitempty"`
	Interests []string `json:"interests"`
}

// PlaceSummary is a compact, trusted catalog place record sent to the model.
type PlaceSummary struct {
	ID                 string                 `json:"id"`
	Name               string                 `json:"name"`
	Category           string                 `json:"category"`
	District           string                 `json:"district"`
	IndoorOutdoor      string                 `json:"indoor_outdoor"`
	PriceLevel         int                    `json:"price_level"`
	TicketPriceVND     int                    `json:"ticket_price_vnd"`
	TypicalDurationMin int                    `json:"typical_duration_min"`
	OpeningHours       map[string][][2]string `json:"opening_hours"`
	Interests          []string               `json:"interests"`
}

// MenuItemSummary is a trusted menu item shown to the model for item selection.
type MenuItemSummary struct {
	ItemID   string `json:"item_id"`
	Name     string `json:"name"`
	Kind     string `json:"kind"`
	PriceVND int    `json:"price_vnd"`
}

// TravelEdge records trusted directed motorbike travel time between two places.
type TravelEdge struct {
	From    string `json:"from"`
	To      string `json:"to"`
	Minutes int    `json:"minutes"`
}

// RainWindowSummary lists hours (0-23 ICT) with rain chance above 60% on a date.
type RainWindowSummary struct {
	Date       string `json:"date"`
	RainyHours []int  `json:"rainy_hours"`
	InForecast bool   `json:"in_forecast"`
}

// CandidatePrompt is the PII-free input for candidate scoring.
type CandidatePrompt struct {
	Trip         agenthttp.TripRequest `json:"trip"`
	GroupCapVND  int64                 `json:"group_cap_vnd"`
	Participants []ParticipantSummary  `json:"participants"`
	Places       []PlaceSummary        `json:"places"`
	Holidays     []holidays.Holiday    `json:"holidays"`
}

// CandidateScore is one scored candidate place returned by the model.
type CandidateScore struct {
	PlaceID string  `json:"place_id"`
	Score   float64 `json:"score"`
	Reason  string  `json:"reason"`
}

// CandidateOutput is the strict JSON structure expected from candidate scoring.
type CandidateOutput struct {
	Candidates []CandidateScore `json:"candidates"`
}

// SchedulePrompt is the PII-free input for proposing a concrete schedule.
type SchedulePrompt struct {
	Trip                 agenthttp.TripRequest        `json:"trip"`
	GroupCapVND          int64                        `json:"group_cap_vnd"`
	LowestPersonalCapVND *int64                       `json:"lowest_personal_cap_vnd,omitempty"`
	Participants         []ParticipantSummary         `json:"participants"`
	Candidates           []PlaceSummary               `json:"candidates"`
	Pinned               []string                     `json:"pinned"`
	Removed              []string                     `json:"removed"`
	Menus                map[string][]MenuItemSummary `json:"menus"`
	Travel               []TravelEdge                 `json:"travel"`
	Weather              []RainWindowSummary          `json:"weather"`
	Holidays             []holidays.Holiday           `json:"holidays"`
}

// ProposedSelection assigns a menu item and quantity to an opaque alias.
type ProposedSelection struct {
	ParticipantAlias string `json:"participant_alias"`
	ItemID           string `json:"item_id"`
	Quantity         int64  `json:"quantity"`
}

// ProposedStop is one stop proposed by the model in Vietnam local time (HH:MM).
type ProposedStop struct {
	Date       string              `json:"date"`
	PlaceID    string              `json:"place_id"`
	Start      string              `json:"start"`
	End        string              `json:"end"`
	Selections []ProposedSelection `json:"selections"`
}

// ScheduleOutput is the strict JSON structure expected from schedule generation.
type ScheduleOutput struct {
	Stops []ProposedStop `json:"stops"`
}

// RepairPrompt feeds backend violations back to the model for one repair round.
type RepairPrompt struct {
	Schedule   SchedulePrompt `json:"schedule"`
	Previous   []ProposedStop `json:"previous"`
	Violations []string       `json:"violations"`
	Round      int            `json:"round"`
}

// Model abstracts the LLM provider for offline tests and Gemini production calls.
type Model interface {
	ScoreCandidates(ctx context.Context, prompt CandidatePrompt) (CandidateOutput, Usage, error)
	ProposeSchedule(ctx context.Context, prompt SchedulePrompt) (ScheduleOutput, Usage, error)
	RepairSchedule(ctx context.Context, prompt RepairPrompt) (ScheduleOutput, Usage, error)
}

// DecodeStrictJSON decodes a single JSON object rejecting unknown fields and trailing data.
func DecodeStrictJSON(data []byte, dst any) error {
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return fmt.Errorf("%w: %w", ErrInvalidModelOutput, err)
	}
	if err := dec.Decode(new(any)); err != io.EOF {
		return fmt.Errorf("%w: trailing JSON", ErrInvalidModelOutput)
	}
	return nil
}

// ValidateCandidateOutput checks candidate scoring output against the strict schema.
func ValidateCandidateOutput(out CandidateOutput) error {
	if len(out.Candidates) == 0 || len(out.Candidates) > 50 {
		return fmt.Errorf("%w: candidates count %d", ErrInvalidModelOutput, len(out.Candidates))
	}
	seen := make(map[string]bool, len(out.Candidates))
	for i, c := range out.Candidates {
		if c.PlaceID == "" || seen[c.PlaceID] {
			return fmt.Errorf("%w: candidate[%d] invalid or duplicate place_id", ErrInvalidModelOutput, i)
		}
		if math.IsNaN(c.Score) || math.IsInf(c.Score, 0) || c.Score < 0 || c.Score > 10 {
			return fmt.Errorf("%w: candidate[%d] score out of range", ErrInvalidModelOutput, i)
		}
		if c.Reason == "" {
			return fmt.Errorf("%w: candidate[%d] missing reason", ErrInvalidModelOutput, i)
		}
		seen[c.PlaceID] = true
	}
	return nil
}

// ValidateScheduleOutput checks schedule output against the strict schema before backend validation.
func ValidateScheduleOutput(out ScheduleOutput, validDates []string, aliases []string) error {
	if len(out.Stops) == 0 || len(out.Stops) > 100 {
		return fmt.Errorf("%w: stops count %d", ErrInvalidModelOutput, len(out.Stops))
	}
	dateSet := make(map[string]bool, len(validDates))
	for _, d := range validDates {
		dateSet[d] = true
	}
	aliasSet := make(map[string]bool, len(aliases))
	for _, a := range aliases {
		aliasSet[a] = true
	}
	for i, s := range out.Stops {
		if s.PlaceID == "" {
			return fmt.Errorf("%w: stop[%d] empty place_id", ErrInvalidModelOutput, i)
		}
		if !dateSet[s.Date] {
			return fmt.Errorf("%w: stop[%d] invalid date %q", ErrInvalidModelOutput, i, s.Date)
		}
		startT, err := parseStrictClock(s.Start)
		if err != nil {
			return fmt.Errorf("%w: stop[%d] invalid start %q", ErrInvalidModelOutput, i, s.Start)
		}
		endT, err := parseStrictClock(s.End)
		if err != nil {
			return fmt.Errorf("%w: stop[%d] invalid end %q", ErrInvalidModelOutput, i, s.End)
		}
		if !endT.After(startT) {
			return fmt.Errorf("%w: stop[%d] end must be after start", ErrInvalidModelOutput, i)
		}
		if len(s.Selections) == 0 || len(s.Selections) > 1000 {
			return fmt.Errorf("%w: stop[%d] selections count %d", ErrInvalidModelOutput, i, len(s.Selections))
		}
		for j, sel := range s.Selections {
			if !aliasSet[sel.ParticipantAlias] {
				return fmt.Errorf("%w: stop[%d].selections[%d] unknown alias", ErrInvalidModelOutput, i, j)
			}
			if sel.ItemID == "" || sel.Quantity < 1 || sel.Quantity > 100 {
				return fmt.Errorf("%w: stop[%d].selections[%d] invalid item or quantity", ErrInvalidModelOutput, i, j)
			}
		}
	}
	return nil
}

func parseStrictClock(value string) (time.Time, error) {
	if len(value) != 5 || value[2] != ':' {
		return time.Time{}, errors.New("clock must be HH:MM")
	}
	t, err := time.Parse("15:04", value)
	if err != nil || t.Format("15:04") != value {
		return time.Time{}, errors.New("invalid clock")
	}
	return t, nil
}
