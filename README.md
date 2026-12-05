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
