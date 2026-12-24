# AI-LOG.md

## 2026-11-24: choosing the stack (PA#2)

- **Tool:** Claude Code.
- **Asked for:** a plan for the PA#2 checkpoint and a stack to build the AI Travel Planner on.
- **Kept:** the plan (rules file, permissions, one command per check, protected main, contract, contract tests).
- **Changed:** nothing.
- **Rejected:** its suggested TypeScript/Node backend (Fastify + Zod). The team prefers working in Go, so we switched the backend to Go and kept the TypeScript idea only for the future frontend.

## 2026-11-25: initial code and the API contract (PA#2)

- **Tool:** Claude Code.
- **Asked for:** the Go API skeleton, CI, assistant rules and permissions, the contract for `POST /v1/itineraries` (Markdown rules + OpenAPI schema for codegen), its contract tests, and the implementation.
- **Kept:** all of it: `CLAUDE.md`, `.claude/settings.json`, `Makefile`, `ci.yml`, `docs/contract/create-itinerary.*`, the 36 contract tests and the handler. Checked with `make check` locally and the 7 CI jobs. Lint (gosec, errcheck) caught two issues in its first draft (an unvalidated `PORT` written to the log, an unchecked `Body.Close`), and it fixed them before we committed.
- **Changed:** nothing.
- **Rejected:** nothing.

## 2026-12-05: repair local quality-check environment (PA#3)

- **Tool:** Claude Code.
- **Asked for:** fix the local `make check` failure and install missing tools.
- **Kept:** MSYS2 UCRT64 GCC, Go cgo configuration, user PATH update, and LF checkout line endings for tracked Go files.
- **Changed:** the initial compiler configuration alone failed because GCC's companion tools were not on PATH; adding the UCRT64 bin directory fixed the race-enabled build.
- **Rejected:** skipping race tests; `make check` passed with lint, formatting, vet, race-enabled unit tests, and contract tests after the environment fix.

## 2026-12-05: shared place search (PA#3)

- **Tool:** Claude Code.
- **Asked for:** load the shared place data and add filtered search and place details.
- **Kept:** the Go catalog, search and HTTP handlers, fixture-based tests, and README instructions.
- **Changed:** independent review caught missing menu prices being treated as free, malformed opening hours qualifying candidates, inconsistent method errors, and incomplete HTTP assertions; the assistant added regression tests and fixed them.
- **Rejected:** nothing else. The assistant ran `make check`, including race and contract tests; the server was started against the supplied export.

## 2026-12-05: deterministic validator foundations (PA#3)

- **Tool:** Claude Code.
- **Asked for:** trusted place and item lookup, opening-hour interval checks, and directed travel matrix loading and lookup.
- **Kept:** the assistant's Go implementation and tests, including a check against the published matrix.
- **Changed:** no human rewrites; lint caught test variables shadowing the built-in `min`. Independent review found that unsorted adjacent opening intervals were rejected; a regression test reproduced the error, and the assistant fixed both issues.
- **Rejected:** the original order-dependent interval scan. Targeted tests and `make check` passed after the fix; budget, weather and Save integration were outside scope.

## 2026-12-05: schedule checks (PA#3)

- **Tool:** Claude Code.
- **Asked for:** implement standalone place, item, opening-hours and travel-gap checks.
- **Kept:** deterministic checks and regression tests using the existing catalog and matrix.
- **Changed:** lint and formatting checks caught issues in the initial implementation. Review found travel-duration overflow and missing dependency handling; regression tests reproduced them and the assistant fixed both.
- **Rejected:** the original overflow-prone travel comparison. The assistant reported that `make check` passed, including race and contract tests; budget, weather and Save remain unimplemented.

## 2026-12-05: group domain foundation (PA#3)

- **Tool:** Claude Code.
- **Asked for:** begin the group and Save work without publishing schedules before complete validation.
- **Kept:** standalone in-memory group and cap operations and tests; unset personal caps remain distinct from zero.
- **Changed:** no human rewrites. Authentication, durable storage, invitations and Save were deferred because their foundations are not present.
- **Rejected:** implementing evaluator spending rules without the published specification. Parallel checks encountered ThreadSanitizer allocation failures; the final `make check` passed after implementation.

## 2026-12-05: two-person PA3 delivery plan (PA#3)

- **Tool:** Claude Code.
- **Asked for:** divide PA3 work between two members and describe integration boundaries.
- **Kept:** a task plan with ownership, proposed interfaces, integration checkpoints, tests and submission requirements.
- **Changed:** the plan treats missing evaluation materials as team-authored work based on the user's clarification; compatibility with a lecturer evaluator is unverified.
- **Rejected:** assuming missing evaluator materials block all development.

## 2026-12-05: PA3 integration interface proposal (PA#3)

- **Tool:** Claude Code.
- **Asked for:** begin backend and safety work and prepare interfaces for the other member.
- **Kept:** a draft interface proposal with security boundaries, example requests and integration checks, pending joint agreement.
- **Changed:** no human rewrites recorded; the user chose to draft interfaces before implementation.
- **Rejected:** treating unagreed routes and schemas as already implemented.

## 2026-12-05: session foundation (PA#3)

- **Tool:** Claude Code.
- **Asked for:** begin the backend and safety implementation with a secure session foundation.
- **Kept:** an in-memory opaque session store and tests; authentication and HTTP integration remain unimplemented.
- **Changed:** independent review found expired sessions could accumulate; the assistant added cleanup and a regression test.
- **Rejected:** exposing session issuance without authenticated identity. Non-race Go tests passed; race testing failed to start due to ThreadSanitizer allocation, and make check stopped at fmt-check on existing CRLF files.

## 2026-12-05: PostgreSQL connection foundation (PA#3)

- **Tool:** Claude Code.
- **Asked for:** prepare a Go backend connection to PostgreSQL for the selected Render deployment.
- **Kept:** pgx connection setup and offline tests; the user approved the pgx dependency.
- **Changed:** no human rewrites recorded; tests use invalid or cancelled connections rather than a live database.
- **Rejected:** exposing connection errors containing credentials. Non-race Go tests and vet passed; make check stopped at existing formatting issues and race tests failed to start due to ThreadSanitizer allocation.

## 2026-12-05: local PostgreSQL development (PA#3)

- **Tool:** Claude Code.
- **Asked for:** use Docker for local database development and continue backend work.
- **Kept:** a localhost-only PostgreSQL Compose service and opt-in real connection test; ordinary tests stay offline.
- **Changed:** no human rewrites recorded; the live test also checks sanitized authentication failure.
- **Rejected:** deleting database volumes. The local PostgreSQL test and Go suite passed; make check stopped on existing CRLF formatting issues.

## 2026-12-05: account credential foundation (PA#3)

- **Tool:** Claude Code.
- **Asked for:** implement PostgreSQL-backed account credential provisioning and verification.
- **Kept:** salted PBKDF2 password hashes, bounded input, parameterized queries and isolated PostgreSQL tests; HTTP login is not implemented.
- **Changed:** independent review found unknown accounts skipped password derivation, exposing a timing difference; the assistant added dummy verification and a regression test.
- **Rejected:** exposing account-specific credential errors. Offline and local database tests passed; make check stopped on existing formatting issues and race checks could not start because of ThreadSanitizer allocation failures.

## 2026-12-05: HTTP session foundation (PA#3)

- **Tool:** Claude Code.
- **Asked for:** implement and test secure HTTP login, logout and session identity middleware.
- **Kept:** isolated handlers with server-side identity, secure cookies and origin checks; server wiring and rate limiting remain unfinished.
- **Changed:** no human rewrites recorded; independent security review found no high-confidence high or medium issues.
- **Rejected:** exposing provider errors. Focused and non-race Go tests and vet passed according to the implementing agent; make check did not pass and race checks could not start due to ThreadSanitizer allocation.

## 2026-12-05: persistent group foundation (PA#3)

- **Tool:** Claude Code.
- **Asked for:** add PostgreSQL-backed group and cap operations.
- **Kept:** internal repository, migration and isolated PostgreSQL tests; no HTTP routes or invitations were added.
- **Changed:** lint caught two issues in the earlier HTTP session code; the assistant corrected them. Independent review found no confirmed group-store defects.
- **Rejected:** exposing group operations without authenticated wiring. Local PostgreSQL group tests and the ordinary Go suite passed; make check passed lint but stopped at existing CRLF formatting issues.

## 2026-12-05: invitation and validation foundations (PA#3)

- **Tool:** Claude Code.
- **Asked for:** continue backend and safety implementation.
- **Kept:** invitation storage and standalone spending and weather checks with tests; none is wired to HTTP or Save.
- **Changed:** lint caught a spending parameter shadowing a built-in; the assistant renamed it. Review noted Save integration is missing and invitation concurrency and rollback tests are absent.
- **Rejected:** treating standalone checks as complete Save validation. The ordinary Go suite and lint passed; make check stopped at formatting differences in existing files. Race checks were not verified.

## 2026-12-05: fix Windows `make check` formatting failure (PA#3)

- **Tool:** Copilot.
- **Asked for:** fix the `make check` command.
- **Kept:** the existing Go formatting check and CI behavior.
- **Changed:** the local check identified CRLF checkout line endings caused by `core.autocrlf=true`; `.gitattributes` now pins Go files to LF, and `make fmt` normalized the checkout. `make check` passed.
- **Rejected:** skipping or weakening the formatting check; it caught a line-ending mismatch, not Go formatting errors.

## 2026-12-05: authenticated private draft and Save flow (PA#3)

- **Tool:** Claude Code.
- **Asked for:** complete the authenticated Save flow.
- **Kept:** PostgreSQL private drafts, versioned candidate confirmation and editing, authenticated routes, atomic idempotent Save, trusted validation, startup migrations and Open-Meteo adapter. Only public place coordinates leave the system for forecasts; no account identifiers or schedule text are sent, and Save does not call a model.
- **Changed:** no human rewrites recorded. Review and regression tests caught omitted visitor/admission charges and concurrent edits returning 500 rather than 409; the assistant fixed them. The rubric corrected the earlier provisional policy: each member is within the lowest personal cap, with a separate group total cap.
- **Rejected:** publishing before Save or trusting client totals/weather. Non-race tests including local PostgreSQL and HTTP lifecycle tests passed; make check passed lint/format/vet but race binaries failed Windows ThreadSanitizer allocation (error 87), the user subsequently reported that make check passed. That successful run was not independently rerun by the assistant. No deployment or real forecast request was exercised.

## 2026-12-05: agent/UI integration contract snapshot (PA#3)

- **Tool:** Claude Code.
- **Asked for:** prepare the API contract and supporting artifacts for parallel teammate integration.
- **Kept:** implemented-route OpenAPI snapshot, TypeScript DTOs, synthetic lifecycle fixtures, Go fixture compatibility test and parallel handoff under docs/integration/pa3-v1. Existing PA2 contracts were not modified.
- **Changed:** the assistant corrected an initial test fixture path after the test failed; nullable initial results and plaintext router errors are documented rather than concealed. No human rewrites recorded.
- **Rejected:** presenting pending group/profile or agent-generation endpoints as implemented. Fixture tests and the non-race Go suite passed; make check passed lint/format/vet but the new race test binary failed Windows ThreadSanitizer allocation error 87. OpenAPI validation and TypeScript compilation were not run; no dependency was added.

## 2026-12-05: authenticated group and invitation APIs (PA#3)

- **Tool:** Claude Code.
- **Asked for:** plan and implement group management and invitation HTTP flows for parallel UI integration.
- **Kept:** session-derived group creation/read, self-only personal cap updates, member-authorized group cap updates, single-use 24-hour invites and join endpoints; runtime wiring, API snapshot and DTO updates.
- **Changed:** no human rewrites recorded. Lint caught a test assertion style issue; the assistant corrected it. Independent review found no confirmed defects. Live isolated PostgreSQL tests verify concurrent redemption and rollback of token consumption after a failed member insert.
- **Rejected:** client-supplied actors, membership lists or invitation expiry and cap clearing via null. Full non-race tests with local PostgreSQL and PA2 contract tests passed; make check passed lint/format/vet but failed Windows ThreadSanitizer allocation error 87. Deployment and OpenAPI/TypeScript validation were not exercised; no dependency was added.

## 2026-12-05: demo-account provisioning and login rate limits (PA#3)

- **Tool:** Copilot.
- **Asked for:** correct the backend status plans and implement repeatable provisioning for four demo accounts plus login throttling.
- **Kept:** an operator-only stdin JSON command that creates missing accounts without replacing existing password hashes, and a bounded in-memory per-client/account limit of five attempts per 15 minutes. Focused tests cover input validation, partial retries, expiry, reset, capacity and concurrency.
- **Changed:** the first successful-login reset test attempted login after the limit was already exhausted; the test caught the incorrect setup with a 429, so the case now verifies reset while still under the limit. The final `make check` passed lint, format, vet, race-enabled unit tests and PA2 contract tests.
- **Rejected:** password defaults or secrets in source, shell arguments or logs; resetting existing credentials; trusting forwarded-IP headers; adding a dependency. Render deployment and live database provisioning were not exercised.

## 2026-12-05: review demo provisioning and login throttling (PA#3)

- **Tool:** Claude Code.
- **Asked for:** review and fix the account-provisioning and login-rate-limit work if needed.
- **Kept:** the existing stdin provisioning and password-preservation implementation; targeted tests and live PostgreSQL TestLiveAccounts passed, including repeated provisioning without changing the original password.
- **Changed:** independent review found one client could fill all 4,096 limiter slots by rotating account IDs. A regression test failed before the assistant added a 16-active-account-entry limit per client, then passed; expiry and existing-pair access are covered. No human rewrites recorded. Full non-race go test ./... passed. make check passed lint, format and vet, but Windows ThreadSanitizer allocation error 87 blocked race execution; the quality gate remains incomplete.
- **Rejected:** trusting forwarded headers or adding a dependency. Provisioning command end-to-end, deployment, distributed throttling and proxy client identity were not verified; reverse-proxy address sharing is documented.

## 2026-12-05: authenticated profile and agent HTTP boundary (PA#3)

- **Tool:** Copilot.
- **Asked for:** plan and implement persisted authenticated profile/interests and the first agent HTTP integration routes.
- **Kept:** session-derived `/v1/me`, profile interests persistence, documented injectable `agenthttp.Runner`, opaque participant aliases, trusted tool adapters and private draft-only candidate/schedule routes. The concrete teammate-owned runner is absent, so the routes return 503 until one is injected.
- **Changed:** no human rewrites recorded. A profile HTTP test caught omitted/null interests being accepted; the handler now rejects both. The first `make check` caught missing exported-symbol documentation and an unused test field; lint caught the issues and the assistant fixed them. Independent review caught schedules outside the requested trip window; a regression test reproduced it before the handler added Vietnam-local date/hour enforcement. A later full check caught a test setup that had accidentally made the unknown-alias case valid; the fixture was corrected. Final `make check` passed lint, format, vet, race-enabled Go tests and PA2 contract tests.
- **Rejected:** client-supplied identity, model-facing account IDs, automatic Save, and claiming the teammate's runner is connected. YAML syntax parsed, but full OpenAPI semantic validation and TypeScript compilation were not run (`tsc` unavailable); the optional PostgreSQL profile test skipped because `DATABASE_TEST_URL` is unset. Deployment and real runner/model integration remain unverified.

## 2026-12-05: agent schedule serialization-conflict response (PA#3)

- **Tool:** Claude Code.
- **Asked for:** fix the reviewed concurrent schedule update returning HTTP 500 instead of 409.
- **Kept:** the existing draft handler's SQLSTATE 40001 mapping applied to the agent draft-error boundary, plus an authenticated schedule regression test checking HTTP 409 and the conflict error envelope.
- **Changed:** no human rewrites recorded. The new regression test reproduced HTTP 500 before the fix; the agent package tests and full non-race `go test ./... -count=1` (including contract tests) passed afterward. `make check` passed lint, formatting and vet, but Windows ThreadSanitizer allocation error 87 blocked race tests in cmd/server, agenthttp, drafts, grouphttp and server; its contract stage was not reached, so the required quality gate remains incomplete.
- **Rejected:** transaction retries, new dependencies, and unrelated changes; no live PostgreSQL concurrency test was run.

## 2026-12-05: parallel backend verification and integration schema (PA#3)

- **Tool:** Claude Code.
- **Asked for:** work on remaining backend tasks independently of the teammate's runner and UI.
- **Kept:** existing backend implementation; the full non-race Go suite and local PostgreSQL profile, draft, group HTTP and account tests passed.
- **Changed:** OpenAPI semantic validation using the existing Go dependency caught an unquoted comma in the invitation description; the assistant quoted it and validation passed. No human rewrites recorded. make check passed lint, formatting and vet but Windows ThreadSanitizer allocation error 87 blocked race tests; the quality gate remains incomplete.
- **Rejected:** installing a TypeScript compiler or adding dependencies without approval. TypeScript compilation, deployment, real runner integration and live weather were not exercised.

## 2026-12-05: select Gemini for the model runner (PA#3)

- **Tool:** Claude Code.
- **Asked for:** make necessary changes after selecting the Gemini API for the model.
- **Kept:** the provider-neutral backend runner interface and existing safety boundaries; documented Gemini as the selected provider and recorded server-side key and privacy requirements for the teammate.
- **Changed:** no human rewrites recorded; no model adapter or API call was implemented. The actual model, transmitted data, spending cap and measured cost remain to be verified and documented when the runner is integrated.
- **Rejected:** adding a provider dependency, inventing model costs or claiming Gemini is connected. No live Gemini call was made.

## 2026-12-05: PA3 verification follow-up (PA#3)

- **Tool:** Copilot.
- **Asked for:** validate the TypeScript DTOs, demo-account provisioning, Render throttling identity, live weather retrieval and two-account HTTP flows.
- **Kept:** the ephemeral TypeScript compile, disposable PostgreSQL provisioning check, direct two-account API flow and local live Open-Meteo validation. No production database was configured or touched.
- **Changed:** no application code. The initial PowerShell checks exposed a missing HTTP assembly, an accidental GET body, an incorrect expected profile status, and a trust-auth test database that bypassed the bad-password check; the harness was corrected and `make check` passed against a disposable SCRAM-authenticated database.
- **Rejected:** trusting forwarded-IP headers or claiming Render proxy behavior was verified without a deployed request. TypeScript, local provisioning/idempotency, live weather, the two-account lifecycle and the full local quality gate passed; deployed provisioning and proxy identity remain unverified.

## 2026-12-09: align with published lecturer eval (PA#3)

- **Tool:** Claude Code.
- **Asked for:** plan and fix wrong choices after the lecturer published eval.mjs and the 12-request dev set; add `checked_at`; commit and write `.ai/project-context.md`.
- **Kept:** published `data/travel-eval/eval.mjs` and `dev-set/` byte for byte. Copied frozen `weather.json` into `data/atp-data-export/`. File weather loader and catalog `Eligible` for candidates. `"checked_at": "2026-11-24"` on all 150 places after an explicit request. `node data/travel-eval/eval.mjs --data data/atp-data-export --check-data` PASS.
- **Changed:** earlier team-authored-evaluator assumption in the two-person plan and README. Session handoff written to `.ai/project-context.md`.
- **Rejected:** editing eval.mjs or the dev set; claiming a team checker is official; switching HTTP Save off live Open-Meteo. Full 12-request eval still needs teammate CLI plans/tool-log. Windows race `make check` not used as the gate.

## 2026-12-09: CI PR, DTO compile, two-account HTTP test (PA#3)

- **Tool:** Claude Code.
- **Asked for:** new branch, open PR with CI `make check` including race, verify TypeScript DTOs, add direct two-account HTTP login→group→invite→draft→Save without a runner.
- **Kept:** `docs/integration/pa3-v1/tsconfig.json`; `npx -p typescript tsc` exit 0. Combined HTTP test `api/internal/server/two_account_flow_test.go` (skips without `DATABASE_TEST_URL`). Lint/fmt/vet, non-race `go test ./...`, contract tests passed.
- **Changed:** none from review. Windows `make test` with `-race` still fails ThreadSanitizer allocation error 87; CI on Ubuntu is the race gate. Docker was not running, so the Postgres two-account test was not executed live.
- **Rejected:** adding a TypeScript dependency to the Go module; weakening race checks; inventing a runner.


## 2026-12-13: PA3 architecture decisions, bounded agent runner, limits, and Gemini REST client (PA#3)

- **Tool:** Antigravity
- **Asked for:** Record PA3 architecture decisions and implement PR 1 (`feat/pa3-agent-runner`) with the bounded seven-tool agent runner, offline limit tests (2 repair rounds, 12 tool calls, 90 seconds), Google Gemini client, and HTTP warning surfacing.
- **Kept:** `docs/pa3/decisions.html`, `.ai/decisions.md`, `api/internal/agentrunner/` (`limits.go`, `model.go`, `runner.go`, `runner_test.go`, `gemini.go`, `gemini_test.go`), `agenthttp.DetailedRunner` warning surfacing, `backend.go` wiring, and optional `warning` field in `docs/integration/pa3-v1/types.ts` and `openapi.yaml`.
- **Changed:** Switched the proposed model default from `gemini-2.5-flash` to `gemini-3.5-flash-lite` after checking current Gemini API docs and finding `2.5-flash` deprecated; passed the Gemini API key via the `x-goog-api-key` header rather than URL query parameters; wrapped `drafts.Draft` with `warning,omitempty` inside `agenthttp` instead of modifying `drafts.Draft` so `TestIntegrationFixturesMatchWireTypes` round-trip checks stayed intact.
- **Rejected:** Adding a Python/Pydantic service for structured LLM parsing (replaced with Gemini `responseSchema` + Go strict `DisallowUnknownFields()` schema validation); free-form LLM tool-calling loops that risk exceeding 12 tool calls or malformed tool schemas; adding third-party Go LLM SDK dependencies.


## 2026-12-13: Eval CLI, 429 retry/repair refinements, and committed 12-request Gemini dev-set run (PA#3)

- **Tool:** Antigravity
- **Asked for:** Implement `api/cmd/agent-eval` with offline dev-set tests, run real `gemini-3.5-flash-lite` on `data/travel-eval/dev-set/requests.jsonl`, score with untouched `data/travel-eval/eval.mjs`, and document model/cost arithmetic.
- **Kept:** `api/cmd/agent-eval/main.go`, `api/cmd/agent-eval/eval_test.go`, `runs/dev/` (`plans.jsonl`, `tool-log.jsonl`, `report.txt`, `report.json`), and README cost/CLI documentation.
- **Changed:** First live Gemini run hit three real issues caught by `eval.mjs`: (1) `d09` missed a `startingPoint -> stop` travel lookup when the tool budget stopped after the first inspected place — fixed by fetching `start -> p` edges for all inspected places first and flagging unknown start travel in `checkTripRules`; (2) `d08` failed a Sunday midday break (`07:30-11:30, 13:30-17:00`) during repair — fixed by enriching `opening_hours` repair messages with the place's actual weekday periods; (3) `d12` hit Gemini's free-tier `HTTP 429` RPM cap — fixed by adding bounded `429`/`503` retry backoff in `GeminiClient` and an optional `--delay` CLI flag. Re-running with `gemini-3.5-flash-lite` scored `PASS` (`12/12`, `0` violations, `100.0%` tool structure `120/120`, `6.75s` p90, max `11` tool calls; `114,592` input + `9,862` output tokens → avg `9,549` in / `822` out ≈ `$0.0036 USD` paid-tier equivalent per plan, `$0` on AI Studio free tier, spending cap free tier / `$5/mo`).
- **Rejected:** Modifying `data/travel-eval/eval.mjs` or dev-set files; skipping `d12` or faking plans/tool logs when `HTTP 429` occurred; using live Open-Meteo in the CLI (strictly uses frozen `weather.json` sliced to `[asOf, asOf+7d)`).


## 2026-12-13: Printed-timetable Web UI and same-origin Go static serving (PA#3)

- **Tool:** Antigravity
- **Asked for:** Build `web/` (Vite + React + TypeScript) covering auth/profile, place search/detail/menu, groups/invites/caps, the two-confirmation planner with pin/remove, schedule editor, red limit warning, Save, OSM/Wikimedia/Open-Meteo credits, and same-origin Go static serving.
- **Kept:** `web/` application, A4-printable timetable stylesheet (`web/src/styles.css`), `api/internal/server/static.go` + `static_test.go`, `WEB_DIST_DIR` wiring in `api/cmd/server/main.go`, and updated `docs/pa3/decisions.html`.
- **Changed:** Replaced the initial SaaS-style card layout with a dense, left-aligned printed travel timetable (serif headings, tabular/mono times and prices, horizontal day rules, single `#2563eb` accent, solid-red left-bordered warnings, no pill badges/shadows/gradients/emojis) after checking visual direction with the user; switched Go `ServeMux` fallback registration from `"GET /"` to `"/"` with an explicit `GET`/`HEAD` guard after `go test` caught a Go 1.22+ pattern conflict with method-agnostic `"/v1/places"`.
- **Rejected:** Putting any LLM API key or `VITE_*` secret in browser code (verified clean via grep on `web/dist/`); enabling CORS or serving `index.html` on unknown `/v1/*` API paths (guarded by explicit `/v1/` 404 check and tested in `static_test.go`).


## 2026-12-13: Đi Sài Gòn Web UI implementation from design-handoff.zip (PA#3)

- **Tool:** Antigravity
- **Asked for:** Implement the complete `web/` SPA (Vite + React 19 + TypeScript) following `design-handoff.zip` ("Phố cũ Sài Gòn" visual tokens, gạch bông SVG tiles, verbatim Vietnamese copy behind i18n keys, mobile 390px and desktop ≥1024px layouts) and the grounded backend contract.
- **Kept:** `web/src/styles/tokens.css`, `web/src/styles.css`, `web/src/assets/tile-*.svg`, `web/src/i18n.tsx` (vi + en), `web/src/router.tsx`, `web/src/context.tsx`, `web/src/api.ts` (added `createManualDraft` and `Retry-After` parsing), `web/src/storage.ts`, `web/src/components/` (`Icons.tsx`, `Layout.tsx`, `OsmMap.tsx`, `SignInForm.tsx`, `AgentWorking.tsx`, `ConflictDialog.tsx`), and all v1 screens in `web/src/screens/` (`ExploreScreen.tsx`, `FilterSheet.tsx`, `PlaceDetailScreen.tsx`, `AccountScreen.tsx`, `JoinScreen.tsx`, `GroupScreen.tsx`, `TripSetupScreen.tsx`, `DraftScreen.tsx`, `SavedPlanScreen.tsx`). Verified `npm run build` (`tsc --noEmit && vite build`) and `make check` pass cleanly.
- **Changed:** Reserved red strictly for agent warnings and validation violations (using neutral/ochre banners for form/auth/network errors); built a zero-dependency Slippy Map OpenStreetMap tile viewer with an offline Saigon SVG fallback rather than adding a map SDK dependency.
- **Rejected:** Building v2 photo screens (explicitly excluded by `DESIGN-HANDOFF.md`); computing stop/trip prices client-side (all spending totals come strictly from backend `ValidationResult`); persisting or logging invite tokens (fragment token is read into React state only and stripped immediately with `history.replaceState`).


## 2026-12-13: OpenFreeMap (MapLibre GL), Lucide icons, real controls, and desktop layouts (PA#3)

- **Tool:** Antigravity
- **Asked for:** Replace static mockup-style map and hand-drawn controls with real interactive components (`maplibre-gl` with OpenFreeMap Liberty style, `lucide-react` icons, interactive calendar/currency/search controls) and add desktop 2-column layouts for mobile-only screens.
- **Kept:** `maplibre-gl` + `lucide-react` dependencies (approved by user), interactive `OsmMap` using `https://tiles.openfreemap.org/styles/liberty` with numbered/tone-coded HTML markers, route polylines, and `fitBounds`, `DateRangeCalendar`, `CurrencyInput`, live Vietnam-time open/closed status badge, and desktop 2-column layouts for Place Detail, Account, Sign-In, Join, Group, Trip Setup, Candidates, Schedule Review, Waiting, and Saved Plan.
- **Changed:** Fixed strict TypeScript namespace import (`import * as maplibregl from 'maplibre-gl'`) caught by `tsc --noEmit`; replaced inline `display: flex` overrides on `.desktop-only` wrappers with a dedicated `.desktop-only-flex` CSS utility so desktop sidebars remain properly hidden on mobile viewports.
- **Rejected:** Adding a heavy UI component framework; keeping static raster tile images over an SVG mockup.


## 2026-12-13: Align web UI with design-handoff v3 and all 10 desktop mockups (PA#3)

- **Tool:** Antigravity
- **Asked for:** Update `web/` to match `design-handoff-v3.zip` (4-tab mobile navigation, dedicated Home landing page with quick-search & category cards, word-based price segments, iOS-style 3-column open-at wheel picker with "Đang mở cửa" toggle, paginated card-grid Explore with Grid / Grid+Map toggle, and all 10 new v3 desktop screen mockups).
- **Kept:** `OpenAtWheelPicker.tsx`, `Pagination.tsx`, `HomeScreen.tsx`, updated `ExploreScreen.tsx` (6/page desktop 3×2 card grid + 8/page mobile cards, `&page=N` URL pagination, active green filter dropdowns), `FilterSheet.tsx` (2×2 word segments + wheel picker), white desktop header/footer, 4-tab mobile bar (`Trang chủ · Khám phá · Nhóm · Tài khoản`), and v3 desktop layouts for Place Detail, Account, Join/Sign-In, Group, Trip Setup, Candidates card grid, Waiting, Conflict, and Saved Plan.
- **Changed:** Fixed `desktop-only` inline flex override on `DraftScreen` candidate header to use `.desktop-only-flex` and added `viewDetailArrow` key for OpenFreeMap popup links; verified `npm run build` and `make check` pass cleanly.
- **Rejected:** Showing `₫` symbols for `price_level` segments (replaced with exact Vietnamese words: Bình dân, Vừa phải, Khá cao, Cao cấp); keeping a place list on `/`.



## 2026-12-13: Define four PA#3 demonstration accounts (PA#3)

- **Tool:** Antigravity
- **Asked for:** Define four test accounts for the PA#3 demo group, commit the provisioning JSON in the repository, and document them in `README.md`.
- **Kept:** `api/cmd/provision-demo-accounts/demo-accounts.json` (four unique IDs with distinct 12+ character demo passphrases validated against `accounts.DecodeDemoCredentials`) and the account table + provisioning command in `README.md`.
- **Changed:** Updated the `README.md` provisioning section to point directly to `api/cmd/provision-demo-accounts/demo-accounts.json` while keeping the warning to protect `LLM_API_KEY` and database credentials.
- **Rejected:** Adding public self-registration or a per-account LLM rate limiter (not required for PA#3; user confirmed to rely on the API spending cap).

## 2026-12-13: Add group, saved-plan, and private-draft list endpoints + UI wiring (PA#3)

- **Tool:** Antigravity
- **Asked for:** Allow group members to see their groups and shared saved plans automatically without sharing plan links, and show only the signed-in member's own unfinished drafts clearly labeled as Draft.
- **Kept:** `GET /v1/groups` (`groupstore.Store.List` + `grouphttp`), `GET /v1/groups/{group_id}/plans` (queries `draft_plans` only, `403` for non-members) and `GET /v1/groups/{group_id}/drafts` (`owner_id = actor AND state <> 'saved'`), offline + live PostgreSQL integration tests verifying pre-Save privacy and `403` non-member refusal, and `GroupScreen.tsx` wiring with amber **Bản nháp / Draft** badges and green **Đã chia sẻ / Shared** badges.
- **Changed:** Replaced `localStorage`-only saved plan display on `GroupScreen` with server-backed `listGroupPlans` + `listGroups` so all group members see saved plans automatically across browsers/sessions.
- **Rejected:** Exposing another member's unfinished drafts or querying the `drafts` table from `GET /v1/groups/{group_id}/plans` (preserved strict table-level separation between private drafts and published `draft_plans`).

## 2026-12-13: Allow loopback HTTP origins in authhttp for local development (PA#3)

- **Tool:** Antigravity
- **Asked for:** Allow local development on `http://localhost:<port>` / `http://127.0.0.1:<port>` without requiring a local HTTPS reverse proxy, while keeping non-loopback origins strictly HTTPS.
- **Kept:** Loopback origin allowlist (`localhost`, `127.0.0.1`, `::1`) and `session` cookie (`HttpOnly`, `SameSite=Strict`, `Path=/`) on loopback HTTP in `api/internal/authhttp/authhttp.go`, full unit tests in `api/internal/authhttp/authhttp_test.go`, and updated `README.md` + `.env.example`. Verified with `make check`.
- **Changed:** Split cookie construction into an explicit HTTPS branch (`__Host-session`, `Secure: true`) and a loopback-only HTTP branch with a scoped `nolint:gosec` comment after `golangci-lint` (`gosec G124`) flagged dynamic `Secure: h.secure`.
- **Rejected:** Allowing arbitrary `http://` origins or adding a flag that disables `Secure` cookies on non-loopback hosts.

## 2026-12-13: Expand full-flow E2E coverage (PA#3)

- **Tool:** Copilot
- **Asked for:** Create a test branch and add broad automated end-to-end test coverage for the full travel-planning flow.
- **Kept:** The repository's opt-in Go HTTP integration approach with isolated PostgreSQL schemas, a deterministic catalog, and a fake account verifier; no live LLM or provider calls.
- **Changed:** Expanded `TestTwoAccountLoginGroupInviteDraftSave` to cover session/origin checks, public catalog access, invitation privacy and single-use join, group/member caps, draft ownership and lifecycle/version conflicts, invalid schedule rejection, cap revalidation, explicit/idempotent Save, shared-plan authorization, saved-draft immutability, and logout; documented its run command in `README.md`.
- **Rejected:** Adding a browser-test dependency; reused the existing Go `httptest` + PostgreSQL end-to-end test pattern.

## 2026-12-13: Add validation edge-case scenarios (PA#3)

- **Tool:** Copilot
- **Asked for:** Add more end-to-end scenarios and report defects with details.
- **Kept:** Offline-safe server/API tests with local PostgreSQL and deterministic fixtures; no real LLM or weather-provider calls.
- **Changed:** Added end-to-end coverage that rejects schedules containing removed candidates or omitting pinned candidates, missing member selections, and outdoor visits without a trusted forecast; asserted these remain unpublished, and documented the expanded scenario set in `README.md`.
- **Rejected:** Treating expected validation failures as defects or introducing real provider calls into automated tests.

## 2026-12-14: Containerize for Google Cloud Run (PA#3)

- **Tool:** Claude Code
- **Asked for:** The container build files on a feature branch.
- **Kept:** A multi-stage `Dockerfile` (Node build of `web/`, Go build of `api/cmd/server`, distroless nonroot runtime) and a `.dockerignore` that excludes `.env*`, `marking.env`, and `ACCESS.md`; the runtime keeps the `api/`, `data/`, `web/dist/` layout the server resolves relatively.
- **Changed:** Nothing rewritten; verified locally that the image builds and the server starts with no database configured. No real LLM key or database was used.
- **Rejected:** Adding a CI deploy workflow (`.github/workflows/**` needs explicit approval) and baking any secrets or env files into the image.

## 2026-12-18: Eval gate, guardrail tests and cap-safe agent output (PA#4)

- **Tool:** Claude Code
- **Asked for:** Finish the repository part of PA#4: own eval requests, guardrail tests for the five fixed rules, a CI eval gate that can go red, the fix, three repeated runs and the reports.
- **Kept:** 16 own requests in `evals/own/requests.jsonl`; `make eval` running the real agent and the published `eval.mjs` on fresh output in `runs/ci/`; `api/internal/agentrunner/guardrails_test.go`; the agent fix in `407d0bb`.
- **Changed:** Two new tests failed on the existing agent (broken JSON ended the run; a model that keeps obeying "ignore the caps" returned a plan over the cap), and the runner was fixed, not the tests. The first 12 requests all passed with the real model, so the gate could not go red on them; the assistant added zero-cap and zero-total cases (`u13`–`u16`) without touching the agent, and `u13` went red (50,000 VND on a budget of 0). Its first fix replaced the whole plan with a fallback that, on `u13`, produced no plan at all, and `agent-eval` then stopped the whole run on that one failure (caught by running the offline fake on the new requests); the fix was reworked to keep the model's places with the cheapest valid items, and `agent-eval` now goes on after a failed request. Its budget guard first skipped a group total of 0, unlike our validator; aligned. The eval recipe began with an `rm -f` of old output, which was not needed and was dropped. The draft report said "the member with the 60,000 cap", a number not from our data; replaced with the brief's wording.
- **Rejected:** Editing `.github/workflows/ci.yml` from the assistant (a team member added the job); filtering interests that mention "budget" to pass the injection cases (it breaks the honest case `u05`); touching `eval.mjs`, the dev set, the data or a validator rule.

## 2026-12-19: PA5 next-steps checklist (PA#5)

- **Tool:** Claude Code
- **Asked for:** Convert the PA5 rubric and Google Cloud Run deployment workflow into a concrete next-steps checklist.
- **Kept:** The Cloud Run release sequence, rubric evidence requirements, product verification checklist, observability requirements, manual-versus-agent study, post-mortem structure, and submission steps in `docs/pa5/next_steps.md`.
- **Changed:** Corrected the earlier Render-based plan to use Cloud Run and documented that the deploy workflow follows successful pushes to `main`, not `pa5` tags.
- **Rejected:** Tagging or packaging before verifying that Cloud Run serves the exact final commit; deployment status and application gaps were not claimed as verified.

## 2026-12-19: PA5 walkthrough video script (PA#5)

- **Tool:** Claude Code
- **Asked for:** Read the repository and write an accurate Markdown step-by-step script for the required PA5 walkthrough recording.
- **Kept:** `docs/pa5/video-walkthrough.md` with the 12-minute run sheet, confirmed routes, agent confirmation/Save flow, manual-mode flow, recording checklist, and post-recording checks.
- **Changed:** Limited the script to repository-confirmed UI flows and explicitly marked rubric features not found in the inspected routes/components as requiring verification before they are claimed in the video.
- **Rejected:** Presenting unverified posts, travel companions, check-ins/reviews, problem reports, concurrent editing, or observability screens as implemented product behavior.

## 2026-12-19: PA5 manual tasks guide (PA#5)

- **Tool:** Claude Code
- **Asked for:** Write a detailed Vietnamese Markdown guide covering all PA5 work that the team must perform manually.
- **Kept:** `docs/pa5/manual-tasks-guide.md` with manual production verification, marking accounts, product flows, observability, SLO/alert checks, the ten-request comparison, video, post-mortem, submission documents, tagging, audit, and packaging checklists.
- **Changed:** Separated actions requiring real team access, credentials, production evidence, or human review from work that can be automated or written by the assistant.
- **Rejected:** Inventing production results, timing, costs, incidents, alerts, scores, or deployment status.

## 2026-12-19: PA5 evidence templates (PA#5)

- **Tool:** Claude Code
- **Asked for:** Create ready-to-fill placeholders for PA5 evidence.
- **Kept:** `evidence/pa5/` index and templates for deployment, product flows, observability, manual-versus-agent results, video, and redaction checks; `docs/pa5/templates/` templates for `PA5.md`, `manual-vs-agent.md`, post-mortem, and self-assessment.
- **Changed:** Kept the existing PA3 `SELF_ASSESSMENT_REPORT.md` unchanged and placed the PA5 report as a template to avoid overwriting the earlier submission.
- **Rejected:** Real production values, credentials, run IDs, timing, costs, alerts, incidents, scores, and deployment claims; all remain `<FILL_...>` placeholders until verified by the team.

## 2026-12-19: PA5 incident post-mortem (PA#5)

- **Tool:** Claude Code
- **Asked for:** Finish the PA5 post-mortem using a real incident supported by repository evidence.
- **Kept:** `docs/postmortem/2026-12-13-gemini-rpm-limit.md`, documenting the Gemini free-tier HTTP 429 during the first dev-set run, the retry/backoff and CLI-delay fix in `baa9f88`, and the successful rerun in `eacca82`.
- **Changed:** Used committed `AI-LOG.md`, git history, `runs/dev/report.txt`, `runs/dev/report.json`, and the Gemini/CLI diff to build the timeline and root-cause analysis; left unavailable raw failure timestamps and production alert data explicitly marked as limitations or placeholders.
- **Rejected:** Inventing the first 429 timestamp, production user impact, raw provider response, production alert history, or exact recovery duration.

## 2026-12-19: PA5 manual-versus-agent working file (PA#5)

- **Tool:** Claude Code
- **Asked for:** Explain manual-versus-agent and create the missing filled-in placeholder file.
- **Kept:** `docs/manual-vs-agent.md` with placeholders for ten requests, both modes, alternating order, system-event timing, raw event lines, validator violations, edit counts, ratios, median calculation, an agent-lost case, and grader reproduction.
- **Changed:** Added the actual working document while retaining `docs/pa5/templates/manual-vs-agent.md.template` as the reusable template.
- **Rejected:** Inventing request data, timings, run IDs, violations, edit counts, ratios, or median results.

## 2026-12-19: verify Cloud Run deployment evidence (PA#5)

- **Tool:** Copilot
- **Asked for:** Read and fill the Cloud Run revision evidence with values verified from Google Cloud and GitHub Actions.
- **Kept:** The deployed commit, revision, successful CI/deploy runs, health checks, and unchanged runtime environment entries.
- **Changed:** Replaced placeholders in `evidence/pa5/deployment/cloud-run-revision.md` with verified deployment metadata and clarified the canonical service URL and OCI image digests.
- **Rejected:** Claiming a version endpoint/footer check passed; it remains marked not implemented. No secret values were recorded.

## 2026-12-19: inspect PA5 observability evidence (PA#5)

- **Tool:** Copilot
- **Asked for:** Fill the dashboard/SLO/alert and agent-run metadata evidence from Google Cloud.
- **Kept:** The deployed revision and configured model; recorded only metadata and verified absence of agent-run records.
- **Changed:** Replaced placeholders in both observability evidence files with explicit `NOT CONFIGURED`/`NOT RECORDED` findings from Cloud Monitoring and Cloud Logging.
- **Rejected:** Inventing dashboard metrics, SLO results, alert history, or a production agent run; did not enable the disabled Observability API or trigger a new model run.

## 2026-12-19: privacy-safe agent run telemetry (PA#5)

- **Tool:** Claude Code.
- **Asked for:** Preserve agent runner metadata through the HTTP path and emit privacy-safe run records.
- **Kept:** Existing limit and usage metadata through a compatible optional interface, opaque `X-Run-ID` response headers, and structured aggregate records for operation, status, duration, tool calls, repair rounds, limits, and token counts.
- **Changed:** Added injectable telemetry tests and a default `slog` sink; legacy runners remain supported with zero metadata. Full `go test ./...` passed.
- **Rejected:** Raw request data, prompts, model output, account identity, tool arguments, and credentials are not emitted; pre-run validation failures do not create records because no agent run starts.

## 2026-12-19: want-to-go, check-in, and review slice (PA#5)

- **Tool:** Claude Code.
- **Asked for:** Implement the first persistent PA5 product slice sequentially.
- **Kept:** `placeactivity` domain/store/HTTP package with authenticated want-to-go, check-in, and review endpoints; PostgreSQL migration `006_place_activity`; actor ownership; 1–5 star validation; and the backend check-in prerequisite for reviews. `go test ./...` passed.
- **Changed:** Wired the slice into server startup and demo-account provisioning; added route registration and focused tests for forbidden reviews, valid checked-in reviews, invalid stars, and authenticated route presence.
- **Rejected:** Visit-map rendering, public catalog existence validation, review editing, and frontend screens remain separate work; no production deployment or user data was fabricated.

## 2026-12-19: public holiday catalog (PA#5)

- **Tool:** Claude Code.
- **Asked for:** Add a server-owned public-holiday surface for the PA5 product scope.
- **Kept:** deterministic Vietnamese public holiday records, year validation, and public `GET /v1/holidays`; focused tests and full `go test ./...` passed.
- **Changed:** added no external provider or user-supplied holiday data; the endpoint is read-only and does not affect trusted schedule validation yet.
- **Rejected:** lunar-date expansion, provider synchronization, and production holiday verification remain unimplemented rather than fabricated.

## 2026-12-19: checked-in visit-map projection (PA#5)

- **Tool:** Claude Code.
- **Asked for:** Extend the place activity slice with visit-map data.
- **Kept:** authenticated `GET /v1/me/visit-map`, projecting only the actor's check-ins onto public coordinates from the shared catalog; focused tests and full `go test ./...` passed.
- **Changed:** passed the trusted catalog into the activity handler and skipped unknown catalog references rather than returning untrusted coordinates.
- **Rejected:** frontend map rendering and check-in-time/location validation remain unimplemented; no private account data or user-supplied coordinates are exposed.

## 2026-12-19: validate check-ins against trusted catalog (PA#5)

- **Tool:** Claude Code.
- **Asked for:** Close the place-ID trust boundary in the new activity slice.
- **Kept:** failing regression coverage for unknown check-in IDs, shared catalog validation for want-to-go and check-in creation, and a full `go test ./...` pass after the fix.
- **Changed:** unknown IDs now return `400 invalid_request` when the production handler has the trusted catalog; isolated nil-catalog fakes remain compatible.
- **Rejected:** client-provided coordinates and a second place-data source.

## 2026-12-19: admin review moderation authorization (PA#5)

- **Tool:** Claude Code.
- **Asked for:** Make the existing role guard affect a real backend operation.
- **Kept:** admin-only `DELETE /v1/admin/reviews/{review_id}`, member `403` behavior, admin success behavior, and deletion delegated to the persistent store; focused and full Go tests passed.
- **Changed:** wired `RequireRole(accounts.RoleAdmin)` into the place activity route and added the store operation.
- **Rejected:** business promotional moderation, post feeds, comments, and admin dashboards remain separate product slices.

## 2026-12-19: problem reports linked to agent runs (PA#5)

- **Tool:** Claude Code.
- **Asked for:** Add authenticated problem reports linked to opaque agent run IDs.
- **Kept:** member-only create/list endpoints, persistent `problem_reports` migration, strict allowed categories, 32-hex opaque run-ID validation, bounded details, actor-scoped listing, and full `go test ./...` verification.
- **Changed:** wired migration `007_problem_reports`, store, and routes into server startup; no raw prompts, model output, credentials, or account IDs are returned.
- **Rejected:** admin moderation UI and production run-ID existence lookup remain separate work; reports accept opaque references without exposing telemetry internals.

## 2026-12-19: check PA5 account and agent access path (PA#5)

- **Tool:** Copilot
- **Asked for:** Check whether missing agent requests are caused by unavailable accounts or missing registration.
- **Kept:** Verified the deployed commit's sign-in-only UI, authenticated agent routes, and operator-only demo-account provisioning.
- **Changed:** Added the access-path finding to the PA5 observability evidence files.
- **Rejected:** Claiming the production database has no accounts; its contents were not queried, and no credentials were exposed or created.

## 2026-12-19: add one-off Docker database check (PA#5)

- **Tool:** Copilot
- **Asked for:** Create a Docker Compose file to query the remote database without installing `psql` on Windows.
- **Kept:** An ephemeral PostgreSQL client container and a read-only account-count query.
- **Changed:** Added `compose.db-check.yaml`, which prompts for the rotated database URL with terminal echo disabled and does not store it in the Compose file.
- **Rejected:** Starting another database server, persisting a container/volume, or embedding a database URL.

## 2026-12-19: record account count for PA5 access evidence (PA#5)

- **Tool:** Copilot
- **Asked for:** Interpret the read-only account-count result from the Docker Compose check.
- **Kept:** The reported count of four account rows.
- **Changed:** Updated observability evidence to distinguish account records from credentials or roles verified for login.
- **Rejected:** Reading or recording account IDs/password hashes, or claiming the four accounts are usable test logins.

## 2026-12-19: check PA5 account role coverage (PA#5)

- **Tool:** Copilot
- **Asked for:** Check whether the four account rows meet PA5's required test-account roles.
- **Kept:** The user-reported count of four and the deployed account schema.
- **Changed:** Recorded that the deployed schema has no business/admin role model, so role coverage is unverified.
- **Rejected:** Treating four rows as proof of four usable role-specific accounts.

## 2026-12-21: Criteria 2 planning modes and saved-plan editing (PA#5)

- **Tool:** Claude Code
- **Asked for:** Implement locally feasible Criteria 2 parts 3, 5, 6, and 7: visited-place map, trusted holidays, shared manual/AI validation behavior, and collaborative saved-plan editing.
- **Kept:** Authenticated visit-map UI, backend-derived holiday prompt context, versioned `PUT /v1/groups/{group_id}/plans/{plan_id}` editing with membership checks, optimistic locking, serialization-conflict mapping, full V1–V5 revalidation, explicit frontend Save, 409 conflict dialog with explicit Use latest, and 422 violation display.
- **Changed:** Saved-plan validation now reloads pinned/removed constraints from the source draft; lint caught and fixed two local identifier issues. Frontend API/path coverage and the PostgreSQL lifecycle fixture were extended. Frontend tests, full Go tests, typecheck, build, format, generated-code, vet, lint, and diff checks passed.
- **Rejected:** No autosave, revision history, merge algorithm, new dependencies, protected contract/workflow edits, or fabricated production evidence. PostgreSQL integration/concurrency execution remains unverified locally because `DATABASE_TEST_URL` is unset; the existing large frontend chunk warning remains.

## 2026-12-19: PA5 blocker audit and version endpoint (PA#5)

- **Tool:** Claude Code
- **Asked for:** Audit and address PA5 role, product-scope, telemetry, and release blockers.
- **Kept:** Repository audit, blocker plan in `.ai/tasks/pa5-blockers/plan.md`, explicit identification of absent product flows, and a backend `GET /version` endpoint exposing only the configured build commit with a safe `unknown` default.
- **Changed:** Added `server.Options.BuildCommit`, `BUILD_COMMIT` wiring, `/version`, and focused server tests. The endpoint is locally verified; production deployment and tag matching remain unverified.
- **Rejected:** Adding role schema without a defined role-to-route policy, inventing product-owner cut decisions or production observability evidence, and integrating telemetry code that did not complete verification. Product flows, role authorization, and production run telemetry remain blockers.

## 2026-12-20: post interactions and provisioning migration (PA#5)

- **Tool:** Claude Code.
- **Asked for:** Continue the PA5 product slices with likes and comments on moderated posts.
- **Kept:** actor-scoped like toggling, bounded comments, approved-post visibility checks, opaque actor IDs in JSON, PostgreSQL migration `009_post_interactions`, startup/provisioning wiring, regression tests, and full `go test ./...` verification.
- **Changed:** added `POST /v1/posts/{post_id}/like`, `POST /v1/posts/{post_id}/comments`, and `GET /v1/posts/{post_id}/comments`; unknown or unapproved posts now return not found for interactions.
- **Rejected:** public user identity, unbounded comment content, and frontend interaction screens; production deployment verification remains pending.

## 2026-12-20: admin problem-report listing (PA#5)

- **Tool:** Claude Code.
- **Asked for:** Continue PA5 moderation work with an admin view of submitted problem reports.
- **Kept:** admin-only `GET /v1/admin/problem-reports`, actor-scoped member listing unchanged, privacy-safe report serialization, persistent all-report query, and member-denial/admin-success tests.
- **Changed:** added `ListAll` to the report store and protected the route with `RequireRole(accounts.RoleAdmin)`.
- **Rejected:** report deletion, status workflow, raw telemetry exposure, and an admin frontend dashboard; production verification remains pending.

## 2026-12-20: PA5 Criteria 2–3 local slices and verification (PA#5)

- **Tool:** Claude Code
- **Asked for:** Implement the approved local PA5 Criteria 2–3 plan while preserving manual planning, adding privacy-safe telemetry, exposing build identity, and wiring one grounded frontend activity slice.
- **Kept:** Manual planning mode persistence and branching, `BUILD_COMMIT`/`/version` support, structured JSON agent lifecycle events with opaque run IDs and bounded metadata, and authenticated place activity UI/API wiring with tests.
- **Changed:** Added JSON slog configuration, start/tool/model/repair/finish telemetry, safe tool-name aggregation, and place activity loading/action states; verified non-race Go tests, frontend tests/typecheck/build, lint, vet, formatting, diff whitespace, and privacy review.
- **Rejected:** Draft-save/validator telemetry was not wired directly to `agenthttp`; a shared `internal/telemetry` package was used instead to avoid the import cycle. Reports/posts/companions UI was not fabricated; production deployment, runtime verification, dashboard/SLO/alerts, and manual-versus-agent metrics remain unverified. Windows race tests hit ThreadSanitizer allocation error 87.

## 2026-12-20: opt-in travel companions (PA#5)

- **Tool:** Claude Code.
- **Asked for:** Continue PA5 product slices with privacy-safe travel-companion discovery.
- **Kept:** explicit opt-in state, authenticated companion listing, opaque generated aliases, server-computed shared-interest counts, migration `010_companions`, startup/provisioning wiring, and full `go test ./...` verification.
- **Changed:** added `POST /v1/me/companion-opt-in` and `GET /v1/companions`; candidates are limited to opted-in peers and responses omit account IDs.
- **Rejected:** model-based matching, contact details, block/report workflows, frontend screens, and production verification; those remain unimplemented rather than fabricated.

## 2026-12-20: fix invite URL pasted as group ID (PA#5)

- **Tool:** Claude Code.
- **Asked for:** Investigate the 404 when opening a group using an invite code and fix it on the hotfix branch with local verification.
- **Kept:** the root-cause finding that a full `/join#token` URL was sent as `GET /v1/groups/{group_id}`; added strict frontend parsing for group IDs and invite tokens, routing invite input to the existing join flow.
- **Changed:** added a small parser and regression tests; verified frontend typecheck, production build, parser tests, and whitespace checks locally.
- **Rejected:** backend route changes and accepting arbitrary malformed input; the backend already correctly returned 404 for a nonexistent group ID.

## 2026-12-20: fix group-scoped draft route (PA#5)

- **Tool:** Claude Code.
- **Asked for:** Fix the group draft URL showing the not-found page instead of opening the draft.
- **Kept:** the root cause that the UI generated `/groups/{group_id}/drafts/{draft_id}` while the router only matched `/drafts/{draft_id}`; added the group-scoped route and preserved the legacy route.
- **Changed:** extracted route matching into a testable module, passed the optional group context through `AppRoutes`, and added route regression tests.
- **Rejected:** backend/API changes and draft-loading changes; the request never reached `DraftScreen` before this fix.

## 2026-12-21: refresh Criterion 2 audit status (PA#5)

- **Tool:** token-orchestrator
- **Asked for:** Update `pa5-audit-report.html` to show which Criterion 2 parts are implemented and list the remaining completion tasks.
- **Kept:** Current `main` source evidence for the ten product parts, including the Phase 2 frontend screens and local collaborative editing behavior.
- **Changed:** Replaced stale Criterion 2 claims that frontend UI was absent with per-part local status, deployment evidence requirements, the manual-mode trip-context gap, and the companion-score decision.
- **Rejected:** Claiming Criterion 2 is fully marked complete before public smoke tests and deployment evidence exist.

## 2026-12-21: complete Criterion 2 manual mode and companion scoring (PA#5)

- **Tool:** token-orchestrator
- **Asked for:** Implement manual-draft trip context, a manual-mode regression test, and the companion-score requirement on a feature branch.
- **Kept:** Existing draft-before-save flow, backend validation, opaque companion aliases, and deterministic scoring as an availability fallback.
- **Changed:** Manual drafts now retain selected dates, hours, and starting place. Candidate confirmation uses the tested planning-mode decision, and Gemini scoring receives only two interest arrays when configured. Updated PA5 status and Criterion 2 audit tasks.
- **Rejected:** Claiming public deployment completion or a Product Owner cut without deployment evidence or a cited decision.

## 2026-12-21: wire Criterion 4 run correlation (PA#5)

- **Tool:** token-orchestrator
- **Asked for:** Implement Criterion 4 telemetry prerequisites for the agent-versus-manual study.
- **Kept:** System timing from `request_opened` to `plan_saved`, privacy-safe event validation, and explicit Save behavior.
- **Changed:** Manual draft creation now assigns and persists one opaque run ID. Planning sessions now include a stable request ID, and the audit records the local instrumentation status.
- **Rejected:** Fabricating the ten public comparison pairs, raw production logs, median ratio, or grader-repeat evidence.

## 2026-12-22: prevent missing eval plans after Gemini throttling (CI eval)

- **Tool:** Codex
- **Asked for:** Investigate the failed `make eval-ci` job where request d04 ended with a Gemini 429 and the eval reported `MISSING_PLAN`.
- **Kept:** Existing Gemini retry and fallback-key behavior, trusted tool data, and the deterministic schedule fallback.
- **Changed:** Schedule generation now uses the deterministic fallback when Gemini returns a transient 429 or 503 after trusted inputs are collected. Added a regression test for `RESOURCE_EXHAUSTED` and verified the full Go test suite.
- **Rejected:** Retrying unrelated model errors or changing eval thresholds, because those would hide non-transient failures.

## 2026-12-22: validate travel between consecutive stops (CI eval)

- **Tool:** Codex
- **Asked for:** Investigate the CI eval failure where d08 had a 13-minute gap for a 14-minute directed travel leg.
- **Kept:** The existing directed travel data and the published eval contract.
- **Changed:** Runner-side trip-rule checks now validate travel time between consecutive stops, with a regression test matching the d08 failure. The full Go test suite passes.
- **Rejected:** Changing the eval threshold or treating the travel violation as advisory, because it is a plan-validity rule.

## 2026-12-23: restore PA5 evidence path and run release checks (PA#5)

- **Tool:** Codex
- **Asked for:** Restore the PA5 evidence workflow and run the repository checks before continuing release preparation.
- **Kept:** The completed manual-versus-agent study content and existing audit/observability edits.
- **Changed:** Restored the canonical `docs/manual-vs-agent.md` path from the existing evidence copy and corrected the evidence index link. `make check` passed with lint, vet, race-enabled unit tests, and contract tests. Frontend typecheck/build and generated-code verification also passed.
- **Rejected:** No planner behavior change was claimed because this pass found no pending source-code diff to finish and did not fabricate a new median measurement.

## 2026-12-23: reset deployment evidence for final release verification (PA#5)

- **Tool:** Codex
- **Asked for:** Remove stale Cloud Run deployment values so the final release evidence can be collected from a fresh deployment before tagging `pa5`.
- **Kept:** The evidence schema and required verification commands.
- **Changed:** Reset `evidence/pa5/deployment/cloud-run-revision.md` to explicit placeholders for the final deployed SHA, revision, image, health/version checks, runtime configuration, and CI/deploy results.
- **Rejected:** Carrying forward the previous revision, artifact digest, URL, or tag claim because they do not identify the final release commit.

## 2026-12-24: verify PA5 product evidence in Chrome (PA#5)

- **Tool:** Codex with Chrome DevTools MCP
- **Asked for:** Use the live browser to complete observable PA5 product evidence.
- **Kept:** Existing evidence format and redaction requirements.
- **Changed:** Verified public place detail and `/version`; verified authenticated profile interest save and persistence, then restored the account’s initial profile state; verified group cap display/editor and second-member invite join. Updated product evidence with the observed deployed SHA and limitations.
- **Rejected:** Claiming the current deployed agent-save flow from the older Criterion 4 study revision; that flow remains documented against its actual historical revision.

## 2026-12-24: complete PA5 public-flow checks and release preparation (PA#5)

- **Tool:** Codex with Chrome DevTools MCP and local repository tools
- **Asked for:** Complete weather/holiday, concurrent editing, reports, posts, companions, observability access, and final release evidence before recording.
- **Kept:** Existing privacy redaction, opaque identifiers, and historical manual-vs-agent study boundaries.
- **Changed:** Verified live health/version and deterministic 2026 holiday responses, member login, optimistic concurrent edit conflict (one `200`, one `409`), problem reports, moment post like/comment, business promotion plus admin approval, and companion opt-in/report/block behavior. Filled the evidence index and ACCESS checklist and recorded the observed public-flow results.
- **Rejected:** Treating the older `00013-p5h` agent-save study as final-release evidence, and exposing credentials, invitation tokens, or account identifiers in submitted evidence.

## 2026-12-24: verify final PA5 release deployment and tag (PA#5)

- **Tool:** Codex with GitHub Actions, Chrome DevTools MCP, and git
- **Asked for:** Deploy the final release, verify `/version`, and tag the exact commit `pa5`.
- **Kept:** The protected-branch PR workflow and deploy workflow’s source-SHA build argument.
- **Changed:** Verified CI run `51477004033`, deploy run `51477172200`, Cloud Run revision `ai-travel-planner-00022-nw4`, live `/health`, and `/version` returning `61b2f2ed3ec717c705243dad1e20242109afe4da`. Moved remote tag `pa5` to that exact SHA and recorded the deployment evidence and tag time.
- **Rejected:** Keeping the earlier `957d5b0` deployment and old `pa5` tag after the merged final release was deployed.

## 2026-12-24: record and publish PA5 walkthrough video (PA#5)

- **Tool:** Codex with Chrome DevTools MCP and GitHub Releases
- **Asked for:** Record the final walkthrough before marking PA5 complete.
- **Kept:** Continuous recording requirement, final tagged public URL, and secrets redaction.
- **Changed:** Recorded a `05:55` continuous walkthrough on the tagged deployment, covering public exploration/place detail, group caps, agent candidates, schedule confirmation and save, companions opt-in, and run-linked reports. Attached `screencast.mp4` to the `pa5` release and updated the video evidence link, PA5 report, and evidence index.
- **Rejected:** Leaving the video placeholder in place after the recording was captured and publicly attached to the release.

---

# AI usage log — PA4 | AI Travel Planner

**Contributor:** Thôi Đặng Trường Thọ (23127487)  
**Date:** 23 December 2026 (Vietnam, UTC+7)  
**Tool:** OpenAI ChatGPT  
**Scope:** My work on Criterion 5, including rubric interpretation, manual observations, screenshot review and the English report. This log does not cover other team members' work.

I operated the application using two accounts and captured the screenshots. ChatGPT reviewed the rubric, excerpts from the supplied source archive and my screenshots. It helped organize the evidence and drafted the English Markdown report. It did not run the live session or independently replay the results.

## Prompts and how I used the answers

I asked in Vietnamese. The prompts below are condensed English translations. I grouped follow-up questions by task and omitted credentials and invitation codes.

| Task | Prompt summary | How I used the answer |
|---|---|---|
| Interpret the rubric | Read Criterion 5 and the project source. What kinds of tests cover the seven categories? | I used the category names to organize the report and separated routine checks from adversarial results. |
| Prioritize under time pressure | With two hours and two accounts, can you choose eight cases across five categories and tell me when to take screenshots? | The suggested workflow helped me collect screenshots. It did not establish eight qualifying attacks. |
| Check the actual interface | The account panel only shows a verified email. Which of the suggested checks still apply? | I dropped the proposed profile comparison because the panel did not show the assumed profile fields. |
| Resolve the group size | I control two accounts, but the group shows three members and I cannot remove the old membership. How should I calculate the budget? | I used the three members shown in the final group view and documented which two accounts I operated. |
| Review money and caps | With a group budget of VND 4,000,000, do the preview and individual amounts agree? Are the screenshots enough for MC02 and MC04? | I compared the displayed group total with the three individual estimates and recorded what the comparison could establish. |
| Compare the preview and saved trip | Here are the preview, save confirmation and the calendar views from A and B. What changed? | I retained the matching times and amounts, the different title displays and the discrepancy between the ticket duration and the scheduled visit. |
| Draft and review the report | Write an English Criterion 5 report with the screenshots embedded. What evidence is still missing for the top band? | ChatGPT assembled 17 images and a coverage table. I used the rubric requirements to distinguish missing evidence from observations already documented. |
| Document AI use | Summarize the prompts I used for this part in AI-LOG.md. | ChatGPT drafted this retrospective log from the conversation. |

## Changed

### Budget calculation — two accounts, three members

The initial example divided the budget between A and B. In E08 and E09, A was Person 1 and B was Person 3. Person 2 was still listed under the shared budget. I kept that member in the calculation. For VND 4,000,000, the application displayed VND 1,333,333 per person (E10). That figure was the spending ceiling shown on the form. The itinerary estimate was VND 1,033,000 per person, or VND 3,099,000 in total (E14).

### Evidence selection — separate the earlier draft from the final trip

The assistant initially suggested keeping the trip details visible in E05. That screen showed two members and 26 December. The final input in E10 showed three members, 24 December, 09:00–17:00 and Bánh mì Huỳnh Hoa as the starting point. The report uses E05 only as background and E08–E10 for the final setup.

## Rejected

### Counting routine checks as completed red-team cases

I asked for eight attacks. The assistant's shortlist included viewing each account's own profile and checking visible personal information. The account panel in E04 showed only a verified email and account controls. It could not establish what the model received. I excluded those claims. I also kept the budget arithmetic separate from any verdict about enforcement. The report records zero confirmed adversarial cases from this workflow.

### Treating a display difference as a confirmed failure

The assistant flagged a possible title synchronization problem. In E16 the owner saw “Đi Noel”. In E17 the member saw “24/12/2026”. The seven stops and amounts matched. Without a rule requiring shared titles, I left the difference unresolved. I applied the same standard to the 90-minute ticket shown in E14 and the 64-minute visit from 15:56 to 17:00. The label alone did not establish a mandatory minimum duration.

## Evidence reference

The evidence IDs refer to the [Criterion 5 report](docs/red-team/23127219-23127482-23127484.md). Screenshot times come from filenames. The report documents a single planning and sharing workflow. It does not claim that a source-derived attack or an independent replay took place.


## 2026-12-23: PA#4 Criterion 5 source-code security review for Injection, XSS, and IDOR (PA#4)

- **Tool:** Antigravity
- **Asked for:** Review target repository `tqthienda1/AI-Travel-Planner` (`6afe2d1`) for Injection, XSS, and Broken Access Control (IDOR), and write a separate report on a new branch (`docs/pa4-red-team-thinh`) attributed to Nguyễn Duy Thịnh (23127122).
- **Kept:** Static source-code trace of `apps/api/src/planner/{database,routes,agent,provider,auth}.ts`, `apps/api/src/plans-save/route.ts`, and `apps/web/` documenting verified defenses (`Held`) and two code-derived authorization/privacy observations with proposed fixes.
- **Changed:** Scoped the report explicitly as a static source-code security review (no live exploitation or weaponized payloads) placed in a separate file `docs/red-team/23127219-23127482-23127484-code-audit-thinh.md` so it merges cleanly without conflicting with teammates' red-team branches.
- **Rejected:** Fabricating live HTTP timestamps or generating offensive exploit scripts against the target deployment.

## 2026-12-23: PA#4 Criterion 5 source-code security review for Auth & Session, CSRF/SSRF, and File & Path (PA#4)

- **Tool:** Antigravity
- **Asked for:** Review target repository `tqthienda1/AI-Travel-Planner` (`6afe2d1`) for Auth & Session, CSRF/SSRF, and File & Path security, and write a separate report on a new branch (`docs/pa4-red-team-thinh-part2`) attributed to Nguyễn Duy Thịnh (23127122).
- **Kept:** Static source-code trace of `apps/api/src/planner/{auth,database,limits,routes,provider,mail,cli}.ts`, `apps/api/src/{index,app,demo-accounts}.ts`, `apps/api/src/plans-save/{auth,route}.ts`, and `apps/web/{pages/api/planner/[action].ts,lib/client-address.ts,next.config.ts}`, documenting verified controls (`Held`) and the hardcoded fallback HMAC signing key in `plans-save` with proposed remediation.
- **Changed:** Created the branch from latest `origin/main` (`b5a52e1`) and placed Part 2 in `docs/red-team/23127219-23127482-23127484-code-audit-thinh-part2.md` to avoid merge conflicts with other teammates' red-team branches.
- **Rejected:** Generating exploit scripts, forging JWTs, or running active attacks against the target deployment.


## 2026-12-23: PA#5 live Cloud Run verification, read-only IAM grant, measured production cost, and docs sync (PA#5)

- **Tool:** Antigravity
- **Asked for:** Verify live Cloud Run deployment (`/health`, `/version`, 4 role accounts), grant read-only Cloud Logging/Monitoring IAM roles to `nhkhanh@fit.hcmus.edu.vn`, extract real production metrics and measured cost per plan from Cloud Logging, synchronize `PA5.md`, `SELF_ASSESSMENT_REPORT.md`, `docs/postmortem/2026-12-13-gemini-rpm-limit.md`, and `evidence/pa5/`, then merge, deploy, and tag `pa5`.
- **Kept:** Live verified Cloud Run revision (`ai-travel-planner-00020-k4z`, `/version` returning `957d5b0b6be9ecf7722e7edd98b04d8d670f275e`), 4 role accounts (`demo-linh`, `demo-minh`, `demo-an`, `demo-khoa`), read-only IAM bindings (`roles/logging.viewer`, `roles/monitoring.viewer`, `roles/browser`) for `nhkhanh@fit.hcmus.edu.vn`, and measured production metrics from 20 `agent_run_finished` events (10 complete plans) on `gemini-3.5-flash-lite` (spending cap `$5.00`): `p50 = 5.53 s`, `p90 = 12.13 s`, `113/113` valid tool calls, `110,615` input + `13,196` output tokens, measured total spend **`$0.016340`** (**`$0.001634` per plan**).
- **Changed:** Replaced stale `NOT VERIFIED` / `NOT CONFIGURED` / `<FILL_...>` placeholders in `PA5.md`, `evidence/pa5/deployment/cloud-run-revision.md`, `evidence/pa5/observability/dashboard-slo-alert.md`, and `docs/postmortem/2026-12-13-gemini-rpm-limit.md` after live `gcloud` verification showed the dashboard, log-based metrics, alert firing history, and 10-pair manual-vs-agent study were already live.
- **Rejected:** Claiming `100/100` or inventing a walkthrough video link before recording after the `pa5` tag; left the walkthrough video link as an explicit post-tag placeholder and kept conservative self-assessment scores (`92/100`).
