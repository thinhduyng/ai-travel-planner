# AI Travel Planner: rules for the coding assistant

These rules apply to Claude Code and any other coding agent working in this repo.
The permissions that enforce them are in `.claude/settings.json`.

## Stack and layout
- `api/`: Go backend (`github.com/thinhduyng/ai-travel-planner/api`, standard `net/http`, PostgreSQL via `pgx/v5`).
  - `cmd/server`: HTTP server entry point; `cmd/provision-demo-accounts`: operator-only demo account provisioning.
  - `internal/server`: route wiring (`server.New`).
  - `internal/api`: **generated** from the OpenAPI spec (`make generate`).
  - `internal/places`, `internal/validator`, `internal/drafts`, `internal/groupstore`, `internal/grouphttp`, `internal/profiles`, `internal/agenthttp`, `internal/accounts`, `internal/database`: domain, persistence, validation, and HTTP handlers.
  - `internal/planner`: legacy PA#2 `Planner` interface + `Fake` for offline tests.
  - `contract/`: HTTP contract tests.
- `data/atp-data-export/`: shared place catalog, menus, and precomputed motorbike travel matrix.
- `docs/contract/`: PA#2 endpoint contracts (`*.md` rules + `*.openapi.yaml` schema).
- `docs/integration/pa3-v1/`: versioned API snapshot, OpenAPI schema, TypeScript DTOs, and synthetic fixtures.
- `web/`: frontend (TypeScript/React, built for PA#3+).

## Commands (identical locally and in `.github/workflows/ci.yml`)
| Check | Command |
|---|---|
| Lint | `make lint` (`golangci-lint`, version pinned in `Makefile`) |
| Format check | `make fmt-check` (fix with `make fmt`) |
| Type check | `make typecheck` (`go vet`) |
| Generated code up to date | `make generate-check` (regenerate with `make generate`) |
| Unit tests | `make test` |
| Contract tests | `make contract` |
| All local checks | `make check` |

Run `make check` before saying a task is done. If it fails, the task is not done.

## Conventions
- **Contracts are the source of truth:** `docs/contract/*.md` rules (§x.y) win over the sibling OpenAPI file; contract test names start with the § they check.
- **Error shape:** API errors use the documented JSON envelope (`{"error":{"code","message","details":[]}}`, with `details` never null) and never leak stack traces, provider names, credentials, or raw model output.
- **Trusted server-side logic:** The LLM reaches place/menu/travel/weather/profile data only through backend tools; money is computed only in Go code; `Save` re-validates all five rules (`V1–V5`) in the backend on every write.
- **Line endings:** Keep Go files on LF (enforced by `.gitattributes` — added after Windows CRLF broke `make fmt-check`, see `AI-LOG.md` 2026-12-05).
- **Concurrency & validation:** Map PostgreSQL serialization conflicts (`SQLSTATE 40001`) to HTTP `409`, not `500` (caught in review, see `AI-LOG.md` 2026-12-05). Treat missing menu prices or malformed opening hours as invalid/ineligible, never as free or open (caught in review, see `AI-LOG.md` 2026-12-05).
- **Dependencies & git:** Standard library first; ask before adding a dependency. Work on a branch and open a PR (`main` is protected). The human makes commits unless explicitly asked.
- **Context:** Use `.ai/project-context.md`, `.ai/decisions.md`, and `.ai/tasks/` only when relevant; inspect before modifying and keep changes minimal.

## Never
- **Never put a model API key or secret in the browser bundle (`web/`), client-side code, logs, or API responses.** Keys stay server-side only.
- **Never call a real LLM or require an API key in unit tests or standard CI (`make test`, `make contract`).** Use fakes/stubs behind the runner/planner interface.
- **Never edit a test, `api/contract/**`, eval data, or a validator rule (`V1–V5`) to make a failing check pass.** Fix the code (or report a contract mismatch and stop).
- **Never let a draft schedule reach the group before explicit user `Save`**, and never bypass the two confirmations, backend validation, or agent limits (2 repair rounds, 12 tool calls, 90 seconds).
- **Never send user names, emails, account IDs, or credentials to a model or weather provider.** Only places/interests go to the model; only public catalog coordinates go to Open-Meteo.
- **Never edit `docs/contract/**`, `api/internal/api/api.gen.go`, or `.github/workflows/**` directly** without explicit approval; regenerate `api.gen.go` with `make generate`.
- **Never read, print, or commit `.env`, `marking.env`, or `ACCESS.md`.** Document new variables in `.env.example` with empty values.
- **Never force-push, push directly to `main`, or claim unverified test passes.**

## AI-LOG.md (course requirement, CSC13114)
`AI-LOG.md` at the root records every task where an assistant did part of the work (PA#1–PA#5). When finishing a task, append an entry at the bottom:

```md
## <YYYY-MM-DD>: <what was worked on> (<milestone, e.g. PA#3>)

- **Tool:** <Claude Code / Copilot / Cursor / none>
- **Asked for:** <the task, in one sentence>
- **Kept:** <what was taken as it came>
- **Changed:** <what was rewritten, and which check/review caught it>
- **Rejected:** <what was thrown away, and why>
```

- Be honest and concise: an account, not a transcript. Never put secrets, API keys, or real user data in `AI-LOG.md`.
- For the LLM feature, document what model is used, its spending cap, what data leaves the system, and measured cost per plan.
