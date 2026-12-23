package companions

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strings"
)

// DB is the database subset required by StoreDB.
type DB interface {
	QueryContext(context.Context, string, ...any) (*sql.Rows, error)
	QueryRowContext(context.Context, string, ...any) *sql.Row
}

// StoreDB persists companion data in PostgreSQL.
type StoreDB struct {
	db     DB
	scorer MatchScorer
}

// NewStore creates a PostgreSQL companion store.
func NewStore(db DB, scorers ...MatchScorer) *StoreDB {
	var scorer MatchScorer
	if len(scorers) > 0 {
		scorer = scorers[0]
	}
	return &StoreDB{db: db, scorer: scorer}
}

func companionAlias() (string, error) {
	var raw [8]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", err
	}
	return "companion-" + hex.EncodeToString(raw[:]), nil
}

func randomReportID() (string, error) {
	var raw [16]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", err
	}
	return hex.EncodeToString(raw[:]), nil
}

// GetOptIn returns whether the actor has opted in to companion discovery.
func (s *StoreDB) GetOptIn(ctx context.Context, actor string) (bool, error) {
	if actor == "" {
		return false, errors.New("invalid actor")
	}
	var optedIn bool
	err := s.db.QueryRowContext(ctx, `SELECT opted_in FROM companion_preferences WHERE account_id = $1`, actor).Scan(&optedIn)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	return optedIn, err
}

// SetOptIn stores the actor's opt-in choice.
func (s *StoreDB) SetOptIn(ctx context.Context, actor string, optIn bool) error {
	if actor == "" {
		return errors.New("invalid actor")
	}
	alias, err := companionAlias()
	if err != nil {
		return err
	}
	var stored string
	err = s.db.QueryRowContext(ctx, `
		INSERT INTO companion_preferences (account_id, public_alias, opted_in)
		VALUES ($1, $2, $3)
		ON CONFLICT (account_id) DO UPDATE SET opted_in = EXCLUDED.opted_in
		RETURNING account_id`, actor, alias, optIn).Scan(&stored)
	return err
}

func computeMatchScore(shared, mine, theirs int) (int, string) {
	union := mine + theirs - shared
	if union <= 0 {
		return 50, "Both opted in for Ho Chi Minh City travel"
	}
	// Weighted Jaccard + overlap boost scaled cleanly to [15, 99].
	jaccard := float64(shared) / float64(union)
	score := int(20 + jaccard*75)
	if shared >= 3 && score < 95 {
		score += 4
	}
	if score > 99 {
		score = 99
	}
	if shared == 0 {
		return 20, "Complementary travel interests"
	}
	return score, fmt.Sprintf("%d shared interest(s) across %d combined topics", shared, union)
}

// List returns opted-in peers without personal identifiers, excluding blocked aliases.
func (s *StoreDB) List(ctx context.Context, actor string) ([]Candidate, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT peer.public_alias,
		       COALESCE((
			SELECT count(*) FROM jsonb_array_elements_text(COALESCE(me.interests, '[]'::jsonb)) mine
			JOIN jsonb_array_elements_text(COALESCE(peer_profile.interests, '[]'::jsonb)) theirs
			  ON lower(mine.value) = lower(theirs.value)
		), 0)::int AS shared_interests,
		       jsonb_array_length(COALESCE(me.interests, '[]'::jsonb))::int AS my_count,
		       jsonb_array_length(COALESCE(peer_profile.interests, '[]'::jsonb))::int AS peer_count,
		       COALESCE(me.interests, '[]'::jsonb)::text AS my_interests,
		       COALESCE(peer_profile.interests, '[]'::jsonb)::text AS peer_interests
		FROM companion_preferences peer
		LEFT JOIN account_profiles peer_profile ON peer_profile.account_id = peer.account_id
		JOIN companion_preferences requester ON requester.account_id = $1 AND requester.opted_in
		LEFT JOIN account_profiles me ON me.account_id = $1
		WHERE peer.opted_in
		  AND peer.account_id <> $1
		  AND NOT EXISTS (
			SELECT 1 FROM companion_blocks b
			WHERE (b.blocker_id = $1 AND b.blocked_alias = peer.public_alias)
			   OR (b.blocker_id = peer.account_id AND b.blocked_alias = requester.public_alias)
		  )
		ORDER BY peer.public_alias`, actor)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	result := []Candidate{}
	for rows.Next() {
		var (
			candidate Candidate
			myCount   int
			peerCount int
			myRaw     string
			peerRaw   string
		)
		if err := rows.Scan(&candidate.Alias, &candidate.SharedInterests, &myCount, &peerCount, &myRaw, &peerRaw); err != nil {
			return nil, err
		}
		candidate.MatchScore, candidate.MatchReason = computeMatchScore(candidate.SharedInterests, myCount, peerCount)
		if s.scorer != nil {
			var mine, theirs []string
			if err := json.Unmarshal([]byte(myRaw), &mine); err != nil {
				return nil, errors.New("invalid stored companion interests")
			}
			if err := json.Unmarshal([]byte(peerRaw), &theirs); err != nil {
				return nil, errors.New("invalid stored companion interests")
			}
			score, reason, err := s.scorer.Score(ctx, mine, theirs)
			if err == nil {
				candidate.MatchScore = score
				candidate.MatchReason = reason
			}
		}
		result = append(result, candidate)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	sort.Slice(result, func(i, j int) bool {
		if result[i].MatchScore != result[j].MatchScore {
			return result[i].MatchScore > result[j].MatchScore
		}
		return result[i].Alias < result[j].Alias
	})
	return result, nil
}

// Block hides an opaque companion alias from future suggestions.
func (s *StoreDB) Block(ctx context.Context, actor, alias string) error {
	alias = strings.TrimSpace(alias)
	if actor == "" || alias == "" {
		return errors.New("invalid block request")
	}
	var exists bool
	err := s.db.QueryRowContext(ctx, `
		WITH target AS (
			SELECT public_alias FROM companion_preferences
			WHERE public_alias = $2 AND account_id <> $1
		), ins AS (
			INSERT INTO companion_blocks (blocker_id, blocked_alias)
			SELECT $1, public_alias FROM target
			ON CONFLICT DO NOTHING
		)
		SELECT EXISTS (SELECT 1 FROM target)`, actor, alias).Scan(&exists)
	if err != nil {
		return err
	}
	if !exists {
		return ErrNotFound
	}
	return nil
}

// Report stores a safety report against an opaque companion alias.
func (s *StoreDB) Report(ctx context.Context, actor, alias, reason string) (Report, error) {
	alias = strings.TrimSpace(alias)
	reason = strings.TrimSpace(reason)
	if actor == "" || alias == "" || reason == "" || len(reason) > 500 {
		return Report{}, errors.New("invalid report")
	}
	id, err := randomReportID()
	if err != nil {
		return Report{}, err
	}
	var report Report
	err = s.db.QueryRowContext(ctx, `
		INSERT INTO companion_reports (id, reporter_id, target_alias, reason)
		SELECT $1, $2, public_alias, $4
		FROM companion_preferences
		WHERE public_alias = $3 AND account_id <> $2
		RETURNING id, target_alias, reason`, id, actor, alias, reason).Scan(&report.ID, &report.TargetAlias, &report.Reason)
	if errors.Is(err, sql.ErrNoRows) {
		return Report{}, ErrNotFound
	}
	return report, err
}
