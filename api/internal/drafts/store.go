// Package drafts stores private drafts and published plans.
package drafts

import (
	"context"
	"database/sql"
	_ "embed"
	"encoding/json"
	"errors"
	"time"

	"github.com/thinhduyng/ai-travel-planner/api/internal/groups"
	"github.com/thinhduyng/ai-travel-planner/api/internal/planvalidation"
	"github.com/thinhduyng/ai-travel-planner/api/internal/telemetry"
)

var (
	// ErrNotFound indicates a missing resource.
	ErrNotFound = errors.New("not found")
	// ErrForbidden indicates an unauthorized actor.
	ErrForbidden = errors.New("forbidden")
	// ErrConflict indicates a stale version or invalid state.
	ErrConflict = errors.New("conflict")
	// ErrInvalid indicates invalid input.
	ErrInvalid = errors.New("invalid input")
	// ErrValidation indicates schedule violations.
	ErrValidation = errors.New("invalid schedule")
)

//go:embed 001_drafts.sql
var migration string

// Validator checks trusted candidate IDs and schedules.
type Validator interface {
	Validate(context.Context, groups.Group, []planvalidation.Stop, []string, []string) planvalidation.Result
	ValidCandidate(string) bool
}

// Store persists drafts and plans.
type Store struct {
	db        *sql.DB
	validator Validator
	telemetry telemetry.Sink
}

// New creates a store for trusted actor IDs.
func New(db *sql.DB, validator Validator) *Store {
	return &Store{db: db, validator: validator}
}

// SetTelemetry configures the optional privacy-safe operational event sink.
func (s *Store) SetTelemetry(sink telemetry.Sink) {
	if s != nil {
		s.telemetry = sink
	}
}

// Draft is a private versioned draft.
type Draft struct {
	ID         string                `json:"id"`
	GroupID    string                `json:"group_id"`
	OwnerID    string                `json:"owner_id"`
	State      string                `json:"state"`
	Version    int64                 `json:"version"`
	Candidates []string              `json:"candidates"`
	Pinned     []string              `json:"pinned"`
	Removed    []string              `json:"removed"`
	Stops      []planvalidation.Stop `json:"stops"`
	Result     planvalidation.Result `json:"result"`
	RunID      string                `json:"run_id,omitempty"`
}

// Plan is a published group plan.
type Plan struct {
	ID      string                `json:"id"`
	DraftID string                `json:"draft_id"`
	GroupID string                `json:"group_id"`
	Version int64                 `json:"version"`
	Stops   []planvalidation.Stop `json:"stops"`
	Result  planvalidation.Result `json:"result"`
	RunID   string                `json:"run_id,omitempty"`
}

// Migrate applies only the drafts schema under an advisory lock.
func Migrate(ctx context.Context, db *sql.DB) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	if _, err = tx.ExecContext(ctx, `SELECT pg_advisory_xact_lock(7063241001)`); err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, migration); err != nil {
		return err
	}
	return tx.Commit()
}
func encode(v any) []byte { b, _ := json.Marshal(v); return b }

// Create creates a private draft for a group member.
func (s *Store) Create(ctx context.Context, id, groupID, actor string, candidates []string) (Draft, error) {
	if id == "" || groupID == "" || actor == "" || s.validator == nil {
		return Draft{}, ErrInvalid
	}
	seen := map[string]bool{}
	for _, v := range candidates {
		if v == "" || seen[v] || !s.validator.ValidCandidate(v) {
			return Draft{}, ErrInvalid
		}
		seen[v] = true
	}
	if candidates == nil {
		candidates = []string{}
	}
	d := Draft{ID: id, GroupID: groupID, OwnerID: actor, State: "candidates_pending", Version: 1, Candidates: candidates, Pinned: []string{}, Removed: []string{}, Stops: []planvalidation.Stop{}, RunID: telemetry.RunID(ctx, "")}
	var exists bool
	err := s.db.QueryRowContext(ctx, `INSERT INTO drafts (id,group_id,owner_id,state,version,candidates,pinned,removed,stops,run_id) SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10 WHERE EXISTS (SELECT 1 FROM group_members WHERE group_id=$2 AND member_id=$3) ON CONFLICT DO NOTHING RETURNING true`, id, groupID, actor, d.State, d.Version, encode(d.Candidates), encode(d.Pinned), encode(d.Removed), encode(d.Stops), d.RunID).Scan(&exists)
	if errors.Is(err, sql.ErrNoRows) {
		return Draft{}, ErrForbidden
	}
	return d, err
}

type rowScanner interface{ Scan(...any) error }

func scanDraft(r rowScanner) (Draft, error) {
	var d Draft
	var c, p, rm, st, result []byte
	err := r.Scan(&d.ID, &d.GroupID, &d.OwnerID, &d.State, &d.Version, &c, &p, &rm, &st, &result, &d.RunID)
	if errors.Is(err, sql.ErrNoRows) {
		return d, ErrNotFound
	}
	if err != nil {
		return d, err
	}
	for _, v := range []struct {
		b   []byte
		out any
	}{{c, &d.Candidates}, {p, &d.Pinned}, {rm, &d.Removed}, {st, &d.Stops}, {result, &d.Result}} {
		if err = json.Unmarshal(v.b, v.out); err != nil {
			return Draft{}, err
		}
	}
	return d, nil
}

const draftColumns = `id,group_id,owner_id,state,version,candidates,pinned,removed,stops,result,run_id`
const planColumns = `id,draft_id,group_id,version,stops,result,run_id`

// Get retrieves a private draft for its owner.
func (s *Store) Get(ctx context.Context, id, actor string) (Draft, error) {
	d, err := scanDraft(s.db.QueryRowContext(ctx, `SELECT `+draftColumns+` FROM drafts WHERE id=$1`, id))
	if err != nil {
		return d, err
	}
	if actor == "" || d.OwnerID != actor {
		return Draft{}, ErrForbidden
	}
	var allowed bool
	err = s.db.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM group_members WHERE group_id=$1 AND member_id=$2)`, d.GroupID, actor).Scan(&allowed)
	if err != nil {
		return Draft{}, err
	}
	if !allowed {
		return Draft{}, ErrForbidden
	}
	return d, nil
}
func (s *Store) locked(ctx context.Context, tx *sql.Tx, id, actor string) (Draft, groups.Group, error) {
	d, err := scanDraft(tx.QueryRowContext(ctx, `SELECT `+draftColumns+` FROM drafts WHERE id=$1 FOR UPDATE`, id))
	if err != nil {
		return d, groups.Group{}, err
	}
	if actor == "" || actor != d.OwnerID {
		return Draft{}, groups.Group{}, ErrForbidden
	}
	var g groups.Group
	err = tx.QueryRowContext(ctx, `SELECT cap_vnd FROM groups WHERE id=$1 FOR UPDATE`, d.GroupID).Scan(&g.CapVND)
	if err != nil {
		return d, g, err
	}
	rows, err := tx.QueryContext(ctx, `SELECT member_id,cap_vnd FROM group_members WHERE group_id=$1 ORDER BY member_id FOR UPDATE`, d.GroupID)
	if err != nil {
		return d, g, err
	}
	defer func() { _ = rows.Close() }()
	g.Members = map[string]*int64{}
	for rows.Next() {
		var id string
		var limit sql.NullInt64
		if err = rows.Scan(&id, &limit); err != nil {
			return d, g, err
		}
		if limit.Valid {
			v := limit.Int64
			g.Members[id] = &v
		} else {
			g.Members[id] = nil
		}
	}
	if err = rows.Err(); err != nil {
		return d, g, err
	}
	if _, ok := g.Members[actor]; !ok {
		return d, g, ErrForbidden
	}
	return d, g, nil
}

// Confirm records the candidate selection.
func (s *Store) Confirm(ctx context.Context, id, actor string, version int64, pinned, removed []string) (Draft, error) {
	tx, err := s.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelSerializable})
	if err != nil {
		return Draft{}, err
	}
	defer func() { _ = tx.Rollback() }()
	d, _, err := s.locked(ctx, tx, id, actor)
	if err != nil {
		return Draft{}, err
	}
	if d.State != "candidates_pending" || d.Version != version {
		return Draft{}, ErrConflict
	}
	allowed := map[string]bool{}
	for _, v := range d.Candidates {
		allowed[v] = true
	}
	seen := map[string]bool{}
	for _, list := range [][]string{pinned, removed} {
		for _, v := range list {
			if !allowed[v] || seen[v] || s.validator == nil || !s.validator.ValidCandidate(v) {
				return Draft{}, ErrInvalid
			}
			seen[v] = true
		}
	}
	if pinned == nil {
		pinned = []string{}
	}
	if removed == nil {
		removed = []string{}
	}
	d.Pinned = pinned
	d.Removed = removed
	d.State = "schedule_pending"
	d.Version++
	_, err = tx.ExecContext(ctx, `UPDATE drafts SET pinned=$2,removed=$3,state=$4,version=$5 WHERE id=$1`, id, encode(pinned), encode(removed), d.State, d.Version)
	if err != nil {
		return Draft{}, err
	}
	if err = tx.Commit(); err != nil {
		return Draft{}, err
	}
	return d, nil
}

// Update saves a reviewed schedule and its validation result.
func (s *Store) Update(ctx context.Context, id, actor string, version int64, stops []planvalidation.Stop) (Draft, error) {
	tx, err := s.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelSerializable})
	if err != nil {
		return Draft{}, err
	}
	defer func() { _ = tx.Rollback() }()
	d, g, err := s.locked(ctx, tx, id, actor)
	if err != nil {
		return Draft{}, err
	}
	if (d.State != "schedule_pending" && d.State != "review") || d.Version != version {
		return Draft{}, ErrConflict
	}
	if s.validator == nil || len(stops) > 100 {
		return Draft{}, ErrInvalid
	}
	stopsJSON, err := json.Marshal(stops)
	if err != nil {
		return Draft{}, ErrInvalid
	}
	d.Stops = stops
	d.Result = s.validator.Validate(ctx, g, stops, d.Pinned, d.Removed)
	d.State = "review"
	d.Version++
	if runID := telemetry.RunID(ctx, ""); runID != "" {
		d.RunID = runID
	}
	_, err = tx.ExecContext(ctx, `UPDATE drafts SET stops=$2,state=$3,version=$4,result=$5,run_id=$6 WHERE id=$1`, id, stopsJSON, d.State, d.Version, encode(d.Result), d.RunID)
	if err != nil {
		return Draft{}, err
	}
	if err = tx.Commit(); err != nil {
		return Draft{}, err
	}
	return d, nil
}

// Save revalidates and publishes the requested draft version.
func (s *Store) Save(ctx context.Context, id, actor string, version int64) (Plan, planvalidation.Result, error) {
	for attempt := 0; ; attempt++ {
		p, result, err := s.save(ctx, id, actor, version)
		var pgErr interface{ SQLState() string }
		if attempt >= 2 || !errors.As(err, &pgErr) || pgErr.SQLState() != "40001" {
			return p, result, err
		}
	}
}

func (s *Store) save(ctx context.Context, id, actor string, version int64) (Plan, planvalidation.Result, error) {
	started := time.Now()
	runID := telemetry.RunID(ctx, "")
	record := func(event, operation, status string, result planvalidation.Result) {
		if s.telemetry == nil || runID == "" {
			return
		}
		s.telemetry.Record(ctx, telemetry.Event{
			Event:      event,
			RunID:      runID,
			Operation:  operation,
			Status:     status,
			DurationMS: time.Since(started).Milliseconds(),
			Violations: len(result.Violations),
		})
	}
	tx, err := s.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelSerializable})
	if err != nil {
		return Plan{}, planvalidation.Result{}, err
	}
	defer func() { _ = tx.Rollback() }()
	d, g, err := s.locked(ctx, tx, id, actor)
	if err != nil {
		return Plan{}, planvalidation.Result{}, err
	}
	if d.Version != version {
		return Plan{}, planvalidation.Result{}, ErrConflict
	}
	if d.State == "saved" {
		p, err := scanPlan(tx.QueryRowContext(ctx, `SELECT `+planColumns+` FROM draft_plans WHERE draft_id=$1`, id))
		return p, p.Result, err
	}
	if d.State != "review" {
		return Plan{}, planvalidation.Result{}, ErrConflict
	}
	if s.validator == nil {
		return Plan{}, planvalidation.Result{}, ErrInvalid
	}
	if d.RunID != "" {
		runID = d.RunID
	}
	result := s.validator.Validate(ctx, g, d.Stops, d.Pinned, d.Removed)
	if len(result.Violations) > 0 {
		record("draft_validation", "save", "blocked", result)
		return Plan{}, result, ErrValidation
	}
	record("draft_validation", "save", "passed", result)
	p := Plan{ID: id, DraftID: id, GroupID: d.GroupID, Version: version, Stops: d.Stops, Result: result, RunID: runID}
	_, err = tx.ExecContext(ctx, `INSERT INTO draft_plans (id,draft_id,group_id,version,stops,result,run_id) VALUES ($1,$2,$3,$4,$5,$6,$7)`, p.ID, p.DraftID, p.GroupID, p.Version, encode(p.Stops), encode(p.Result), p.RunID)
	if err != nil {
		return Plan{}, result, err
	}
	_, err = tx.ExecContext(ctx, `UPDATE drafts SET state='saved' WHERE id=$1`, id)
	if err != nil {
		return Plan{}, result, err
	}
	if err = tx.Commit(); err != nil {
		return Plan{}, result, err
	}
	record("draft_saved", "save", "success", result)
	return p, result, nil
}
func scanPlan(r rowScanner) (Plan, error) {
	var p Plan
	var st, re []byte
	err := r.Scan(&p.ID, &p.DraftID, &p.GroupID, &p.Version, &st, &re, &p.RunID)
	if errors.Is(err, sql.ErrNoRows) {
		return p, ErrNotFound
	}
	if err != nil {
		return p, err
	}
	if err = json.Unmarshal(st, &p.Stops); err != nil {
		return Plan{}, err
	}
	err = json.Unmarshal(re, &p.Result)
	return p, err
}

// GetPlan retrieves a published plan for a group member.
func (s *Store) GetPlan(ctx context.Context, groupID, planID, actor string) (Plan, error) {
	p, err := scanPlan(s.db.QueryRowContext(ctx, `SELECT `+planColumns+` FROM draft_plans WHERE id=$1 AND group_id=$2`, planID, groupID))
	if err != nil {
		return p, err
	}
	var allowed bool
	err = s.db.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM group_members WHERE group_id=$1 AND member_id=$2)`, groupID, actor).Scan(&allowed)
	if err != nil {
		return Plan{}, err
	}
	if actor == "" || !allowed {
		return Plan{}, ErrForbidden
	}
	return p, nil
}

func (s *Store) checkGroupMember(ctx context.Context, groupID, actor string) error {
	if groupID == "" {
		return ErrInvalid
	}
	if actor == "" {
		return ErrForbidden
	}
	var exists, allowed bool
	err := s.db.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM groups WHERE id=$1), EXISTS (SELECT 1 FROM group_members WHERE group_id=$1 AND member_id=$2)`, groupID, actor).Scan(&exists, &allowed)
	if err != nil {
		return err
	}
	if !exists {
		return ErrNotFound
	}
	if !allowed {
		return ErrForbidden
	}
	return nil
}

// UpdatePlan edits a published group plan with optimistic version control.
func (s *Store) UpdatePlan(ctx context.Context, groupID, planID, actor string, version int64, stops []planvalidation.Stop) (Plan, planvalidation.Result, error) {
	for attempt := 0; ; attempt++ {
		plan, result, err := s.updatePlan(ctx, groupID, planID, actor, version, stops)
		var pgErr interface{ SQLState() string }
		if attempt >= 2 || !errors.As(err, &pgErr) || pgErr.SQLState() != "40001" {
			return plan, result, err
		}
	}
}

func (s *Store) updatePlan(ctx context.Context, groupID, planID, actor string, version int64, stops []planvalidation.Stop) (Plan, planvalidation.Result, error) {
	if version <= 0 || len(stops) > 100 || s.validator == nil {
		return Plan{}, planvalidation.Result{}, ErrInvalid
	}
	tx, err := s.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelSerializable})
	if err != nil {
		return Plan{}, planvalidation.Result{}, err
	}
	defer func() { _ = tx.Rollback() }()

	plan, err := scanPlan(tx.QueryRowContext(ctx, `SELECT `+planColumns+` FROM draft_plans WHERE id=$1 AND group_id=$2 FOR UPDATE`, planID, groupID))
	if err != nil {
		return Plan{}, planvalidation.Result{}, err
	}
	var allowed bool
	if err = tx.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM group_members WHERE group_id=$1 AND member_id=$2)`, groupID, actor).Scan(&allowed); err != nil {
		return Plan{}, planvalidation.Result{}, err
	}
	if actor == "" || !allowed {
		return Plan{}, planvalidation.Result{}, ErrForbidden
	}
	if plan.Version != version {
		return Plan{}, planvalidation.Result{}, ErrConflict
	}
	var groupCap int64
	if err = tx.QueryRowContext(ctx, `SELECT cap_vnd FROM groups WHERE id=$1 FOR UPDATE`, groupID).Scan(&groupCap); err != nil {
		return Plan{}, planvalidation.Result{}, err
	}
	group := groups.Group{CapVND: groupCap, Members: map[string]*int64{}}
	rows, err := tx.QueryContext(ctx, `SELECT member_id,cap_vnd FROM group_members WHERE group_id=$1 ORDER BY member_id FOR UPDATE`, groupID)
	if err != nil {
		return Plan{}, planvalidation.Result{}, err
	}
	for rows.Next() {
		var memberID string
		var memberCap sql.NullInt64
		if err = rows.Scan(&memberID, &memberCap); err != nil {
			_ = rows.Close()
			return Plan{}, planvalidation.Result{}, err
		}
		if memberCap.Valid {
			value := memberCap.Int64
			group.Members[memberID] = &value
		} else {
			group.Members[memberID] = nil
		}
	}
	if err = rows.Err(); err != nil {
		_ = rows.Close()
		return Plan{}, planvalidation.Result{}, err
	}
	_ = rows.Close()
	var pinnedJSON, removedJSON []byte
	if err = tx.QueryRowContext(ctx, `SELECT pinned,removed FROM drafts WHERE id=$1 FOR UPDATE`, plan.DraftID).Scan(&pinnedJSON, &removedJSON); err != nil {
		return Plan{}, planvalidation.Result{}, err
	}
	var pinned, removed []string
	if err = json.Unmarshal(pinnedJSON, &pinned); err != nil {
		return Plan{}, planvalidation.Result{}, err
	}
	if err = json.Unmarshal(removedJSON, &removed); err != nil {
		return Plan{}, planvalidation.Result{}, err
	}
	result := s.validator.Validate(ctx, group, stops, pinned, removed)
	if len(result.Violations) > 0 {
		return Plan{}, result, ErrValidation
	}
	stopsJSON, err := json.Marshal(stops)
	if err != nil {
		return Plan{}, planvalidation.Result{}, ErrInvalid
	}
	updatedVersion := plan.Version + 1
	if _, err = tx.ExecContext(ctx, `UPDATE draft_plans SET stops=$1,result=$2,version=$3 WHERE id=$4 AND group_id=$5 AND version=$6`, stopsJSON, encode(result), updatedVersion, planID, groupID, version); err != nil {
		return Plan{}, planvalidation.Result{}, err
	}
	plan.Version = updatedVersion
	plan.Stops = stops
	plan.Result = result
	if err = tx.Commit(); err != nil {
		return Plan{}, planvalidation.Result{}, err
	}
	return plan, result, nil
}

// ListPlans returns all published plans for a group to a current group member.
// It queries only draft_plans and never exposes unsaved drafts.
func (s *Store) ListPlans(ctx context.Context, groupID, actor string) ([]Plan, error) {
	if err := s.checkGroupMember(ctx, groupID, actor); err != nil {
		return nil, err
	}
	rows, err := s.db.QueryContext(ctx, `SELECT `+planColumns+` FROM draft_plans WHERE group_id=$1 ORDER BY id DESC`, groupID)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	plans := []Plan{}
	for rows.Next() {
		p, err := scanPlan(rows)
		if err != nil {
			return nil, err
		}
		plans = append(plans, p)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return plans, nil
}

// ListDrafts returns only the caller's own unfinished private drafts in a group.
func (s *Store) ListDrafts(ctx context.Context, groupID, actor string) ([]Draft, error) {
	if err := s.checkGroupMember(ctx, groupID, actor); err != nil {
		return nil, err
	}
	rows, err := s.db.QueryContext(ctx, `SELECT `+draftColumns+` FROM drafts WHERE group_id=$1 AND owner_id=$2 AND state <> 'saved' ORDER BY id DESC`, groupID, actor)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	list := []Draft{}
	for rows.Next() {
		d, err := scanDraft(rows)
		if err != nil {
			return nil, err
		}
		list = append(list, d)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return list, nil
}
