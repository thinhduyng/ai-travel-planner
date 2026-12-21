# AI Travel Planner

Generates day-by-day travel itineraries with an LLM.

## Deployed app

Live on Google Cloud Run (region `asia-southeast1`, database on Supabase): **https://ai-travel-planner-811732902604.asia-southeast1.run.app**

Log in with one of the public demo accounts listed in [Provision four demonstration accounts](#provision-four-demonstration-accounts).

## Model, data, and cost per plan

- **Provider & model:** Google Gemini **`gemini-3.5-flash-lite`** via Go stdlib `net/http` (`LLM_PROVIDER=gemini`, `LLM_MODEL=gemini-3.5-flash-lite`, `LLM_API_KEY` server-side only; never in `web/`, git, or logs).
- **Shared place data:** `data/atp-data-export/` — 150 checked Ho Chi Minh City places (`places.json`, `menu_items.json`, `travel_time_matrix.json`) published by the class product owners, plus the frozen dev-set `weather.json` copy for offline CLI evaluation.
- **Data sent to Google Gemini:** Only trip dates/hours, opaque participant aliases (`traveler-...` / eval IDs `me`, `m1`..`m5`), interests, budget caps, and compact catalog/menu/weather/travel data. Never account IDs, real names, emails, or credentials.
- **Limits:** Hard-enforced in Go (`api/internal/agentrunner`): **2 repair rounds**, **12 tool calls**, and **90 seconds** (active agent processing across a run; human reading time between Confirmation 1 and Confirmation 2 is not charged against the 90s processing budget).
- **Spending cap & measured cost per plan:** Running on Google AI Studio's free tier (or capped at $5/month if upgraded to paid tier). Measured across the committed 12-request dev-set run (`runs/dev/`): `114,592` input tokens and `9,862` output tokens total → **`9,549` input + `822` output tokens per plan**. At Gemini 3.5 Flash-Lite paid list rates (`$0.25 / 1M` input, `$1.50 / 1M` output): `(9,549 / 1,000,000 × $0.25) + (822 / 1,000,000 × $1.50) = $0.00239 + $0.00123 ≈ $0.0036 USD (~90 VND) per plan` (`$0` on the AI Studio free tier).

## Run the API

```bash
cp .env.example .env
make run            # http://localhost:8080/health
```

Requires Go (version in `api/go.mod`) and `make`. The server loads `data/atp-data-export/places.json` and `menu_items.json` at startup; `make run` starts it from `api/`, where the relative path is `../data/atp-data-export`. Missing or invalid files prevent startup.

The lecturer's published checker is `data/travel-eval/eval.mjs`. Keep `eval.mjs` and `data/travel-eval/dev-set/` byte for byte. Copy `dev-set/weather.json` into `data/atp-data-export/` (already present in this tree) so CLI `get_weather` can read the frozen forecast.

Produce `plans.jsonl` and `tool-log.jsonl` from the command line with one command (reads frozen `weather.json` from `--data`, never live weather; add `--delay 4s` if needed for free-tier RPM limits):

```bash
cd api && go run ./cmd/agent-eval \
  --data ../data/atp-data-export \
  --requests ../data/travel-eval/dev-set/requests.jsonl \
  --plans ../runs/dev/plans.jsonl \
  --tools ../runs/dev/tool-log.jsonl
```

Score a run with:

```bash
node data/travel-eval/eval.mjs --data data/atp-data-export \
  --requests data/travel-eval/dev-set/requests.jsonl \
  --plans runs/dev/plans.jsonl --tools runs/dev/tool-log.jsonl
```

The committed real `gemini-3.5-flash-lite` run in [`runs/dev/`](runs/dev/) scores **`PASS`** (`12/12` plans, `0` violations, `0` over-budget plans, `100.0%` tool structure `120/120`, `6.75 s` p90, `7.8 s` slowest, max `11` tool calls).

Do not treat a team-authored checker as the marking evaluator. The published data folder uses `places.json`, `menu_items.json` and `travel_time_matrix.json`; `dataset.json` is not required. Overnight closing times such as `26:00` are opening hours until 02:00 the next day. Menu items are the only cost; do not add `ticket_price_vnd` on top of a `ticket` item.

### PA#4: held-out run and eval gate

- **Agent command for the held-out run** (one request at a time, writes both files before exiting):

  ```bash
  cd api && go run ./cmd/agent-eval --data <data folder> --requests <requests.jsonl> \
    --plans <out>/plans.jsonl --tools <out>/tool-log.jsonl
  ```

  `go run` needs the Go modules in the module cache: run `cd api && go mod download` (or `go build -o ../bin/agent-eval ./cmd/agent-eval` and call `bin/agent-eval` with the same flags) while dependencies are installed, before the network is cut.

- **Model host the run must reach:** `generativelanguage.googleapis.com` (HTTPS, Google Gemini API). No other host is called; `weather.json` is read from the data folder.
- **Variables (`marking.env`, never in git):** `LLM_API_KEY`, `LLM_PROVIDER=gemini`, `LLM_MODEL=gemini-3.5-flash-lite`.
- **Eval gate:** `make eval` runs the real agent on the dev set and on our own requests ([`evals/own/requests.jsonl`](evals/own/requests.jsonl)), writing fresh plans and tool logs to `runs/ci/`, then runs the published `eval.mjs` on each; any non-zero exit fails. `make eval-dev` / `make eval-own` run one set. Needs `LLM_API_KEY` (in CI: the repository secret).

`GET /v1/places` returns places in a `places` array. Optional filters are `category`, `district`, `price_level` (1–4), and `weekday` (`mon`–`sun`) paired with `time` (`HH:MM`, Vietnam local time). `GET /v1/places/{id}` returns `place` and `menu`. Menu prices include admission where applicable; do not add the displayed ticket price again.

## Local PostgreSQL

With Docker Compose installed, start the local development database from the repository root:

```bash
docker compose up -d
```

PostgreSQL listens only on `127.0.0.1:55432`. The demo connection URL is `postgres://travel_demo:travel_demo_password@127.0.0.1:55432/travel_demo?sslmode=disable`; these credentials are for local development only. Data persists in a named Docker volume. `docker compose down` stops and removes the container without removing that volume.

The database integration test is opt-in; normal tests do not require PostgreSQL. Once the database is ready, run it from the repository root:

```bash
cd api
DATABASE_TEST_URL='postgres://travel_demo:travel_demo_password@127.0.0.1:55432/travel_demo?sslmode=disable' go test ./internal/database -run TestOpenLivePostgres -v
```

Run the two-account HTTP end-to-end flow (login, group, invite, draft review, pin/removal and member-selection checks, budget and missing-forecast rejection, explicit Save and shared-plan access) with:

```bash
cd api
DATABASE_TEST_URL='postgres://travel_demo:travel_demo_password@127.0.0.1:55432/travel_demo?sslmode=disable' go test ./internal/server -run TestTwoAccountLoginGroupInviteDraftSave -count=1 -v
```

## Agent/UI integration

The versioned implemented-route snapshot, OpenAPI schema, TypeScript DTOs, synthetic fixtures and parallel ownership handoff are in [`docs/integration/pa3-v1/`](docs/integration/pa3-v1/README.md). It covers available group/invitation and draft routes and distinguishes pending profile and agent-generation endpoints. Fixture compatibility is tested in `api/internal/integrationcontract/`.

## Authenticated drafts and explicit Save

Set `DATABASE_URL` and `PUBLIC_ORIGIN` in the server process environment to enable the authenticated routes. `PUBLIC_ORIGIN` is the exact origin without a trailing slash: any HTTPS origin in deployment (e.g. `https://planner.example.com`), or a loopback HTTP origin (`http://localhost:8080`, `http://localhost:5173`, `http://127.0.0.1:8080`, or `http://[::1]:8080`) for local development. Both must be set together; leaving both unset preserves the offline PA2 server. Startup applies versioned account/group migrations and the draft schema. Existing manually-created tables must be reconciled with the migration ledger before enabling startup migrations; never drop application data to resolve a conflict.

On HTTPS origins, session cookies use `__Host-session` with `Secure`, `HttpOnly`, and `SameSite=Strict`. On loopback HTTP origins, session cookies use `session` with `HttpOnly` and `SameSite=Strict` so local testing works directly without a reverse proxy; non-loopback HTTP origins are always rejected. The browser must send the exact Origin on login/logout and writes. Sessions are in memory and restart signs everyone out. Account provisioning currently uses the internal account repository; public registration is not implemented. Authenticated group creation/read, cap updates and invitation issue/join routes are available; their schemas and examples are in the integration snapshot.

| Method / path | Request |
|---|---|
| `POST /v1/sessions` | `{"id":"account-id","password":"..."}` |
| `POST /v1/sessions/logout` | No body |
| `POST /v1/groups/{group_id}/drafts` | `{"candidate_place_ids":["p001"]}` |
| `GET /v1/drafts/{draft_id}` | No body; draft owner only |
| `POST /v1/drafts/{draft_id}/candidates/confirm` | `{"version":1,"pinned_place_ids":["p001"],"removed_place_ids":[]}` |
| `PUT /v1/drafts/{draft_id}/schedule` | `{"version":2,"stops":[{"place_id":"p001","start":"2026-12-07T09:00:00+07:00","end":"2026-12-07T10:00:00+07:00","selections":[{"member_id":"account-id","item_id":"catalog-item-id","quantity":1}]}]}` |
| `POST /v1/drafts/{draft_id}/save` | `{"version":3}` |
| `GET /v1/groups/{group_id}/plans/{plan_id}` | No body; current group members only |

Use IDs from the actual catalog, not the illustrative IDs above. Creation consumes candidates from the agent/UI integration; it does not generate them. Confirmation and edits return the incremented version. An invalid schedule can remain a private review draft, but Save returns `422` with named violations and publishes nothing. Save requires the current review version and rechecks persisted edits, pins/removals, catalog items, hours, directed travel, trusted costs, current membership/caps and weather. Repeated Save of the same published version returns the same plan. Saved drafts cannot be edited.

Spending uses menu item prices only (including admission where represented by the menu), each member is limited by the lowest set personal cap, and total spending by the group cap. Unset personal caps do not contribute a limit; zero is a real cap. Outdoor/mixed stops require trusted hourly coverage inside the seven-day window; provider failure rejects Save rather than skipping rain validation. The server sends only public catalog coordinates to Open-Meteo to obtain rain probabilities, never account identifiers, credentials or schedule text. No model is called by Save.

## Provision four demonstration accounts

The operator-only provisioning command reads a JSON array from standard input and uses `DATABASE_URL`. Supply exactly four unique account IDs and four distinct passwords of at least 12 characters.

The four public test accounts defined in [`api/cmd/provision-demo-accounts/demo-accounts.json`](api/cmd/provision-demo-accounts/demo-accounts.json) hold no real data and are intentionally public for PA#3 evaluation (keep a spending cap on `LLM_API_KEY`, and never commit real API keys or database credentials):

| Account ID | Password | Suggested demo role |
|---|---|---|
| `demo-linh` | `demo-password-linh-01` | Group creator / trip planner |
| `demo-minh` | `demo-password-minh-02` | Group member (lower personal cap) |
| `demo-an` | `demo-password-an-03` | Group member (higher personal cap) |
| `demo-khoa` | `demo-password-khoa-04` | Group member (optional / unset cap) |

Run from `api/` after setting `DATABASE_URL`:

```bash
go run ./cmd/provision-demo-accounts < ./cmd/provision-demo-accounts/demo-accounts.json
```

The command applies the account migration if needed, creates missing accounts, and leaves existing credentials unchanged. It prints only the number of accounts created. If provisioning stops partway through, rerun it with the same input to finish safely.

Login allows five validly-shaped attempts per client-address/account pair per 15-minute window. A successful login clears that pair's counter; blocked requests return `429` with `Retry-After`. Each client address may occupy at most 16 active account entries, so rotating account IDs cannot fill the shared 4,096-entry table from one address. The limiter is in memory and resets on process restart; it uses the connection address and does not trust forwarded-IP headers. Behind a reverse proxy, users sharing a proxy address share this capacity; verify this on Render before deployment. It is not a distributed or account-wide brute-force defense.

Run database-backed draft tests with `DATABASE_TEST_URL` pointing to the local demo database. Tests create isolated schemas and remove only those test schemas.

## Checks (same commands as CI)

```bash
make lint
make fmt-check
make typecheck
make generate-check
make test
make contract
make check          # all of them except generate-check
```

- Assistant rules: [`CLAUDE.md`](CLAUDE.md) · permissions: [`.claude/settings.json`](.claude/settings.json)
- Endpoint contracts: [`docs/contract/`](docs/contract/)
- API code generated from the OpenAPI spec: `make generate`
