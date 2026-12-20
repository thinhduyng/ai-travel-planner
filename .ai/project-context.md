# Project Context

Stable facts for a new session. Do not treat this as a contract. Markdown contracts in `docs/contract/` still win.

## Product and ownership

- Course project: AI Travel Planner (CSC13114 / PA3).
- `main` is protected. Work on a branch; do not force-push or commit unless asked.
- This owner: backend and safety (auth, groups, drafts, Save, validation, provisioning, rate limits, profile, agent HTTP boundary).
- Teammate: Gemini runner (`agenthttp.Runner`), seven-tool adapter, UI, CLI that emits published `plans.jsonl` / `tool-log.jsonl`.
- PA2 `POST /v1/itineraries` and `docs/contract/` must not be edited. Errors use `{"error":{"code","message","details":[]}}` with `details` never null.

## Tech stack

- Go API: `api/` module `github.com/thinhduyng/ai-travel-planner/api`, standard `net/http`.
- PostgreSQL via approved pgx v5.13.0. Local Docker: `postgres://travel_demo:travel_demo_password@127.0.0.1:55432/travel_demo?sslmode=disable` on port 55432.
- No new dependencies without asking. Tests/CI use `planner.Fake`; never require a real model key in unit tests.
- The Gemini runner is wired in `api/cmd/server/backend.go`; its key stays server-side. Generation is unavailable without the required server configuration.
- Hosting intent: Render + PostgreSQL. Not verified in production.

## Architecture (implemented)

- Sessions: in-memory opaque tokens; cookie `__Host-session`; exact HTTPS Origin; `authhttp.Actor` only.
- Accounts: PBKDF2, `CreateIfMissing`, operator command `api/cmd/provision-demo-accounts` (stdin JSON, four distinct accounts, never resets passwords).
- Login limiter: 5 attempts / 15 min per client IP + account; max 16 entries per client; ignores forwarded-IP headers.
- Groups/invites: authenticated HTTP; 24h single-use hashed tokens; self-only personal caps; any member may set group total.
- Drafts: `candidates_pending` → `schedule_pending` → `review` → `saved`. Save is atomic, idempotent, never called by the agent. Invalid schedules can persist privately; 422 on Save publishes nothing.
- Validation: menu-item costs only (do not add `ticket_price_vnd` on top of a `ticket` item); every member needs a selection; paid admission needs a `ticket` kind; lowest set personal cap; outdoor rain **>60%** (exactly 60 allowed). Overnight hours `"26:00"` already work in `OpenDuring`.
- Profile: `GET /v1/me`, `PUT /v1/me/profile`.
- Agent HTTP: `POST /v1/groups/{group_id}/agent/candidates` and `POST /v1/drafts/{draft_id}/agent/schedule`; opaque aliases; no Save.

## Lecturer eval (source of truth)

- Keep **byte for byte**: `data/travel-eval/eval.mjs`, `data/travel-eval/dev-set/requests.jsonl`, `data/travel-eval/dev-set/weather.json`.
- Do not treat a team-authored checker as official.
- Catalog folder for `--data`: `data/atp-data-export/` (`places.json`, `menu_items.json`, `travel_time_matrix.json`).
- Frozen weather copy: `data/atp-data-export/weather.json` (copy of the published dev-set file). CLI `get_weather` must read this file; HTTP Save still uses live Open-Meteo.
- Each place now has `"checked_at": "2026-11-24"` so `--check-data` can run. Last verified:

```
node data/travel-eval/eval.mjs --data data/atp-data-export --check-data
→ PASS (150 places, 150 candidates, 602 items, 150 travel nodes, 9 weather days)
```

- A committed 12-request run reports `PASS` in `runs/dev/report.txt`; its plan and tool-log outputs are in `runs/dev/`. Re-score with:

```
node data/travel-eval/eval.mjs --data data/atp-data-export \
  --requests data/travel-eval/dev-set/requests.jsonl \
  --plans <run>/plans.jsonl --tools <run>/tool-log.jsonl
```

- Eval tool args differ from HTTP/Go tools (e.g. `get_weather` `{date, hour?}`, `get_profile` `{member}`); the runner and eval adapter bridge the formats.

## Build and test

From repo root: `make check` (lint, fmt-check, vet, race tests, PA2 contract). `make generate-check` is for a clean tree / CI.
Windows ThreadSanitizer often fails with allocation error 87; do not weaken race checks. Non-race `cd api && go test ./...` has been the reliable local suite.
Live DB tests: `DATABASE_TEST_URL` as above; they skip when unset.

## Conventions

- Never read, print, or commit `.env`. Document new vars in `.env.example` with empty values.
- Never put secrets, provider errors, or stack traces in HTTP responses.
- Append honest `AI-LOG.md` entries when an assistant does work.
- Integration snapshot (not PA2 contract): `docs/integration/pa3-v1/`.

## Remaining (this owner, independent of teammate)

- Render deploy, operational provisioning, proxy vs `RemoteAddr` throttling, live weather on deploy.
- Optional: persist agent-run counters — coordinate schema with teammate first.
- DTO compilation and a direct two-account HTTP test were added in merged PR #12; see `.ai/tasks/pa3-checklist.md` for current verification limits.

## Remaining (joint)

- Verify the complete two-account flow on the target deployment and complete submission artifacts. The runner, CLI and UI are merged; the committed eval run reports PASS.
- `make check` on 2026-12-13 failed locally at Windows ThreadSanitizer allocation error 87; confirm the full gate in CI.
