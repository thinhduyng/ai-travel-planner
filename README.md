# AI Travel Planner

Generates day-by-day travel itineraries with an LLM.

## Run the API

```bash
cp .env.example .env
make run            # http://localhost:8080/health
```

Requires Go (version in `api/go.mod`) and `make`. The server loads `data/atp-data-export/places.json` and `menu_items.json` at startup; `make run` starts it from `api/`, where the relative path is `../data/atp-data-export`. Missing or invalid files prevent startup.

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

## Agent/UI integration

The versioned implemented-route snapshot, OpenAPI schema, TypeScript DTOs, synthetic fixtures and parallel ownership handoff are in [`docs/integration/pa3-v1/`](docs/integration/pa3-v1/README.md). It covers available group/invitation and draft routes and distinguishes pending profile and agent-generation endpoints. Fixture compatibility is tested in `api/internal/integrationcontract/`.

## Authenticated drafts and explicit Save

Set `DATABASE_URL` and `PUBLIC_ORIGIN` in the server process environment to enable the authenticated routes. `PUBLIC_ORIGIN` is the exact HTTPS origin, e.g. `https://planner.example.com` (no trailing slash). Both must be set together; leaving both unset preserves the offline PA2 server. Startup applies versioned account/group migrations and the draft schema. Existing manually-created tables must be reconciled with the migration ledger before enabling startup migrations; never drop application data to resolve a conflict.

Use HTTPS through a same-origin reverse proxy in local development: cookies always use Secure, HttpOnly, SameSite=Strict and the `__Host-` prefix. The browser must send the exact Origin on login/logout and writes. Sessions are in memory and restart signs everyone out. Account provisioning currently uses the internal account repository; public registration is not implemented. Authenticated group creation/read, cap updates and invitation issue/join routes are available; their schemas and examples are in the integration snapshot.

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
