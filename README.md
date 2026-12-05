# AI Travel Planner

Generates day-by-day travel itineraries with an LLM.

## Run the API

```bash
cp .env.example .env
make run            # http://localhost:8080/health
```

Requires Go (version in `api/go.mod`) and `make`. The server loads `data/atp-data-export/places.json` and `menu_items.json` at startup; `make run` starts it from `api/`, where the relative path is `../data/atp-data-export`. Missing or invalid files prevent startup.

`GET /v1/places` returns places in a `places` array. Optional filters are `category`, `district`, `price_level` (1–4), and `weekday` (`mon`–`sun`) paired with `time` (`HH:MM`, Vietnam local time). `GET /v1/places/{id}` returns `place` and `menu`. Menu prices include admission where applicable; do not add the displayed ticket price again.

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
