# PA3 checklist

Status as of 2026-12-09 on `feat/pa3-verify-ci-http-dto`. You = backend/safety. Member 2 = Gemini runner, CLI, UI.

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
- [x] Agent HTTP boundary (503 until runner injected); opaque aliases
- [x] Keep published `data/travel-eval/` byte for byte
- [x] Frozen weather copy in `data/atp-data-export/weather.json`
- [x] `checked_at` on 150 places; `--check-data` PASS
- [x] File weather loader (`weather.LoadFile`)
- [x] Catalog `Eligible` for agent candidates
- [x] Docs: README eval commands, two-person plan, `.ai/project-context.md`, `AI-LOG.md`
- [ ] Open PR / CI green on this branch (`make check` including race) — local Windows TSan error 87; CI on Ubuntu is the race gate
- [x] TypeScript DTO compile in `docs/integration/pa3-v1/` (`npx -p typescript tsc --project docs/integration/pa3-v1/tsconfig.json`)
- [x] Direct two-account HTTP test (login → group → invite → draft → Save, no runner); skips without `DATABASE_TEST_URL` (Docker daemon was not running here)
- [ ] Render + PostgreSQL, secrets, four demo accounts on deploy
- [ ] Confirm limiter behind Render proxy (`RemoteAddr` vs shared proxy IP)
- [ ] Live Open-Meteo on deployed Save
- [ ] Optional: persist agent-run counters (agree schema with Member 2 first)

## Member 2 (agent and experience)

- [ ] Inject Gemini `agenthttp.Runner` in `api/cmd/server/backend.go` (not `nil`)
- [ ] Seven tools against trusted backend; no account IDs in prompts
- [ ] Agent limits: 2 repair rounds, 12 tool calls, 90s (all three, or criteria 2–4 zero)
- [ ] CLI: data folder + requests → published `plans.jsonl` + `tool-log.jsonl`, frozen weather
- [ ] Map eval tool args (`get_weather` `{date, hour?}`, `get_profile` `{member}`)
- [ ] Web: sign-in, group, search, request, candidate confirm, schedule edit, Save
- [ ] Credit OSM / Wikimedia / Open-Meteo; keys never in the browser

## Joint / submission

- [ ] Full eval PASS on 12 published requests
- [ ] Two real accounts: group, invite, 8–12 candidates, pin/remove, invalid Save 422, valid Save twice
- [ ] `make check` + clean `make generate-check`
- [ ] Recording ≤5 min
- [ ] `PA3.md`, `SELF_ASSESSMENT_REPORT.md`, README, honest `AI-LOG.md`
- [ ] Tag `pa3`, zip including `.git`; no secrets in the zip
