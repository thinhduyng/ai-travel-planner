# PA3 checklist

Status as of 2026-12-13, checked against local `main` at `7738d6d`. You = backend/safety. Member 2 = Gemini runner, CLI, UI. Checked means implemented or supported by the cited evidence, not necessarily deployed or re-tested live.

## Your side (backend and safety)

- [x] PA2 `POST /v1/itineraries` and `docs/contract/` left unchanged
- [x] Sessions: opaque token, `__Host-session`, exact Origin, `authhttp.Actor`
- [x] Accounts: PBKDF2, `CreateIfMissing`, operator `provision-demo-accounts`
- [x] Login limiter: 5/15 min, 16 entries/client, ignore forwarded-IP
- [x] Groups, invites, self-only personal caps, group total cap
- [x] Drafts: `candidates_pending` → `schedule_pending` → `review` → `saved`
- [x] Atomic idempotent Save; agent never Saves; invalid stays private; 422 publishes nothing
- [x] Validator: menu-only cost, member selection, paid admission `ticket`, lowest personal cap, rain **>60%**, overnight `26:00`
- [x] Profile: `GET /v1/me`, `PUT /v1/me/profile`
- [x] Agent HTTP boundary and injected Gemini runner; opaque aliases (`api/cmd/server/backend.go`)
- [x] Keep published `data/travel-eval/` byte for byte
- [x] Frozen weather copy in `data/atp-data-export/weather.json`
- [x] `checked_at` on 150 places; `--check-data` PASS
- [x] File weather loader (`weather.LoadFile`)
- [x] Catalog `Eligible` for agent candidates
- [x] Docs: README eval commands, two-person plan, `.ai/project-context.md`, `AI-LOG.md`
- [x] Backend verification PR #12 merged into `main`
- [ ] Verify current `main` CI green (`make check` including race); 2026-12-13 local run failed at Windows ThreadSanitizer error 87
- [x] TypeScript DTO compile in `docs/integration/pa3-v1/` (`npx -p typescript tsc --project docs/integration/pa3-v1/tsconfig.json`)
- [x] Direct two-account HTTP test (login → group → invite → draft → Save, no runner); skips without `DATABASE_TEST_URL` (Docker daemon was not running here)
- [ ] Render + PostgreSQL, secrets, four demo accounts on deploy
- [ ] Confirm limiter behind Render proxy (`RemoteAddr` vs shared proxy IP)
- [ ] Live Open-Meteo on deployed Save
- [ ] Optional: persist agent-run counters (agree schema with Member 2 first)

## Member 2 (agent and experience)

- [x] Inject Gemini `agenthttp.Runner` in `api/cmd/server/backend.go` when configured
- [x] Seven tools against trusted backend; no account IDs in prompts
- [x] Agent limits: 2 repair rounds, 12 tool calls, 90s (offline tests in `api/internal/agentrunner/`)
- [x] CLI: data folder + requests → published `plans.jsonl` + `tool-log.jsonl`, frozen weather
- [x] Map eval tool args (`get_weather` `{date, hour?}`, `get_profile` `{member}`)
- [x] Web: sign-in, group, search, request, candidate confirm, schedule edit, Save (implementation merged; deployed flow not verified here)
- [ ] Verify OSM / Wikimedia / Open-Meteo credits and browser bundle contains no keys on deployment

## Joint / submission

- [x] Full eval PASS on 12 published requests: committed `runs/dev/` outputs re-scored on 2026-12-13; 0 violations, 120/120 valid tool calls
- [ ] Verify the full two-account flow on the target deployment: group, invite, 8–12 candidates, pin/remove, invalid Save 422, valid Save twice
- [ ] `make check` + clean `make generate-check` — generate-check passed on clean baseline 2026-12-13; make check failed locally at race tests (TSan error 87)
- [ ] Recording ≤5 min
- [ ] `PA3.md`, `SELF_ASSESSMENT_REPORT.md`, README, honest `AI-LOG.md`
- [ ] Tag `pa3`, zip including `.git`; no secrets in the zip
