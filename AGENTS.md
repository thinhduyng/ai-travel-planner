# Repository Guidelines

## Project Structure & Module Organization

- `api/` is the Go backend with entries in `api/cmd/`, packages in `api/internal/`, and contract tests in `api/contract/`.
- `web/` is the React/Vite frontend with screens, components, and tests under `web/src/` and `web/tests/`.
- `data/` holds catalog and evaluation fixtures. API contracts are in `docs/contract/`; CI workflows are in `.github/workflows/`.

## Build, Test, and Development Commands

- `make run` starts the API at `http://localhost:8080`.
- `docker compose up -d` starts local PostgreSQL.
- `make check` runs lint, formatting, `go vet`, unit, and contract tests. Use `make fmt` to format Go files.
- `make generate-check` verifies generated OpenAPI code. Run `make generate` after changing the schema.
- `make eval` runs the agent evaluation gate and requires `LLM_API_KEY`.
- `cd web; npm ci; npm run dev` starts the frontend. Use `npm run typecheck` and `npm run build` to check it.

## Coding Style & Naming Conventions

Use idiomatic Go with LF line endings and `gofmt`, Go package naming, and `mixedCaps` identifiers. Use TypeScript, PascalCase components, and camelCase functions and values. Treat `docs/contract/` as the source of truth and regenerate `api/internal/api/api.gen.go`.

## Testing Guidelines

Backend tests use Go’s standard `testing` package and end in `_test.go`. `make test` runs non-contract tests with the race detector, while `make contract` runs HTTP contract tests. Run frontend `typecheck` and `build` for UI changes.

## Commit & Pull Request Guidelines

Recent commits use Conventional Commit-style subjects such as `feat(web): add ...`. Use a short imperative subject with a type and scope. Open a branch and PR against protected `main` with a change summary, test commands and results, linked issues when applicable, and UI screenshots. Mention schema, migration, generated-code, and configuration changes.

## AI-LOG.md

When an assistant contributes, append an entry to root `AI-LOG.md` when finished.

```md
## <YYYY-MM-DD>: <what was worked on> (<milestone, for example PA#3>)

- **Tool:** <Claude Code / Copilot / Cursor / none>
- **Asked for:** <the task, in one sentence>
- **Kept:** <what was taken as it came>
- **Changed:** <what was rewritten, and which check or review caught it>
- **Rejected:** <what was thrown away, and why>
```

Keep the entry honest and concise. Never include secrets or real user data. For LLM work, record the model, spending cap, external data, and measured cost per plan.

## Security & Configuration

Copy `.env.example` to `.env`. Keep keys and database credentials server-side. Do not commit `.env`, `marking.env`, or `ACCESS.md`.
