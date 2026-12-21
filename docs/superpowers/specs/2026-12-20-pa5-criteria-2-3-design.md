# PA#5 Criteria 2–3 Feature Design

## Intent

Improve the deployed product's PA#5 coverage on Criteria 2 and 3 from the current feature branch. Criterion 2 needs the existing backend slices to be usable from the frontend and manual planning must remain manual. Criterion 3 needs privacy-safe, structured run telemetry that can support verification and later production evidence.

## Goals

- Keep manual mode from invoking the AI scheduler.
- Expose the already-implemented place activity, problem report, posts, and companion capabilities through minimal frontend flows where their current APIs are sufficient.
- Connect holiday data to planning only where the existing contracts and validator can support it without weakening trust-boundary validation.
- Add privacy-safe structured JSON telemetry with a stable run ID across an agent planning lifecycle.
- Emit lifecycle events for request start, agent/tool/model activity, repair, validation, and save.
- Inject `BUILD_COMMIT` into production images and document verifiable deployment identity.
- Add focused tests for manual-mode branching, telemetry schema/propagation, and sensitive-data exclusion.
- Update PA5 documentation and audit status only from verified repository or deployment evidence.

## Non-goals

- No fabricated production metrics, alert history, or manual-vs-agent measurements.
- No secrets, credentials, prompts, model output, names, emails, or account IDs in logs, evidence, or committed files.
- No collaborative editing redesign for saved plans in this first feature slice; it requires a separate contract and concurrency design.
- No direct edits to generated API code or contract files unless regeneration or an approved contract change is required.
- No commit of `ACCESS.md` or other local secret-bearing files.

## Constraints

- Existing Go backend, React/TypeScript frontend, PostgreSQL persistence, and standard-library-first conventions remain in place.
- Backend validation and authorization remain authoritative.
- Existing agent limits, confirmations, and draft-before-save behavior must not be bypassed.
- Tests must not call a real model or require an API key.
- The current branch contains pre-existing PA5 working-tree changes; only feature-related files will be staged.

## Approaches considered

### 1. Minimal verified slice — selected

Fix manual mode, expose backend slices with small screens/components, and implement structured aggregate/lifecycle telemetry using the existing `slog` and run metadata patterns. Add tests and evidence hooks as each capability lands. This gives the best balance of score impact, correctness, and time while preserving current architecture.

### 2. Full PA5 product expansion

Implement all ten Criterion 2 domains, collaborative saved-plan editing, production dashboards, alerts, and the complete measurement study in one branch. This maximizes theoretical coverage but is too broad to verify safely in one change set and risks regressions in protected flows.

### 3. Documentation-only completion

Update `PA5.md`, audit report, and evidence without changing product behavior. This is fast but cannot improve the deployment-visible Criterion 2 and 3 requirements and would leave known product bugs.

## Design

### Manual mode

The frontend will carry the selected planning mode with the draft's client-side setup state. AI mode may invoke agent scheduling after candidate confirmation. Manual mode will bypass agent scheduling and enter the existing schedule editing/validation flow. The backend remains the source of truth for candidate, schedule, and save validation.

### Criterion 2 frontend slices

Each slice will reuse existing API helpers and established screen/layout patterns. New UI will be minimal and authenticated, with explicit loading/error states and no new dependency. Where an existing backend contract lacks a required rubric capability, the gap will be recorded rather than hidden behind an incomplete UI. Product-owner cuts, if any, will be documented with their source link in `PA5.md`.

### Telemetry

The server will use a JSON `slog` handler with a stable service attribute. A privacy-safe run context will carry one run ID through candidate generation, scheduling, final validation, and save where the existing request lifecycle permits. Events will contain only operational metadata: event name, run ID, operation, status, duration, counters, error class, and model/token/cost fields already approved by project rules. Tool arguments, prompts, outputs, identities, and credentials remain excluded.

The first implementation will make events searchable and testable. A dashboard, SLO, alert, and ten-request comparison require deployment-side evidence and will not be claimed until actually verified.

### Deployment identity

The Docker build will accept a `BUILD_COMMIT` argument and expose it to the server. The deploy workflow will pass the workflow run SHA. `/version` will be verified after deployment before the release is represented as a PA5-tagged build.

## Verification

- Focused frontend tests for manual-mode branching and existing route behavior.
- Backend unit tests for telemetry event shape, run ID propagation, and redaction/privacy constraints.
- `npm run typecheck`, frontend build, parser tests, and `make check` where the local environment permits.
- `go test ./...` without race instrumentation if Windows ThreadSanitizer allocation prevents `go test -race`.
- Review `git diff --check` and inspect staged files before commit.
- Update `AI-LOG.md` with what was kept, changed, rejected, and which check caught any assistant mistake.
