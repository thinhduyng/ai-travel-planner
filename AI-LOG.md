# AI-LOG.md

## 2026-11-24: choosing the stack (PA#2)
Tool: Claude Code.
Asked for: a plan for the PA#2 checkpoint and a stack to build the AI Travel Planner on.
Kept: the plan (rules file, permissions, one command per check, protected main, contract, contract tests).
Changed: nothing.
Rejected: its suggested TypeScript/Node backend (Fastify + Zod). The team prefers working in Go, so we switched the backend to Go and kept the TypeScript idea only for the future frontend.

## 2026-11-25: initial code and the API contract (PA#2)
Tool: Claude Code.
Asked for: the Go API skeleton, CI, assistant rules and permissions, the contract for `POST /v1/itineraries` (Markdown rules + OpenAPI schema for codegen), its contract tests, and the implementation.
Kept: all of it: `CLAUDE.md`, `.claude/settings.json`, `Makefile`, `ci.yml`, `docs/contract/create-itinerary.*`, the 36 contract tests and the handler. Checked with `make check` locally and the 7 CI jobs. Lint (gosec, errcheck) caught two issues in its first draft (an unvalidated `PORT` written to the log, an unchecked `Body.Close`), and it fixed them before we committed.
Changed: nothing.
Rejected: nothing.

## 2026-12-05: repair local quality-check environment (PA#3)
Tool: Claude Code.
Asked for: fix the local `make check` failure and install missing tools.
Kept: MSYS2 UCRT64 GCC, Go cgo configuration, user PATH update, and LF checkout line endings for tracked Go files.
Changed: the initial compiler configuration alone failed because GCC's companion tools were not on PATH; adding the UCRT64 bin directory fixed the race-enabled build.
Rejected: skipping race tests; `make check` passed with lint, formatting, vet, race-enabled unit tests, and contract tests after the environment fix.

## 2026-12-05: shared place search (PA#3)
Tool: Claude Code.
Asked for: load the shared place data and add filtered search and place details.
Kept: the Go catalog, search and HTTP handlers, fixture-based tests, and README instructions.
Changed: independent review caught missing menu prices being treated as free, malformed opening hours qualifying candidates, inconsistent method errors, and incomplete HTTP assertions; the assistant added regression tests and fixed them.
Rejected: nothing else. The assistant ran `make check`, including race and contract tests; the server was started against the supplied export.

## 2026-12-05: deterministic validator foundations (PA#3)
Tool: Claude Code.
Asked for: trusted place and item lookup, opening-hour interval checks, and directed travel matrix loading and lookup.
Kept: the assistant's Go implementation and tests, including a check against the published matrix.
Changed: no human rewrites; lint caught test variables shadowing the built-in `min`. Independent review found that unsorted adjacent opening intervals were rejected; a regression test reproduced the error, and the assistant fixed both issues.
Rejected: the original order-dependent interval scan. Targeted tests and `make check` passed after the fix; budget, weather and Save integration were outside scope.

## 2026-12-05: schedule checks (PA#3)
Tool: Claude Code.
Asked for: implement standalone place, item, opening-hours and travel-gap checks.
Kept: deterministic checks and regression tests using the existing catalog and matrix.
Changed: lint and formatting checks caught issues in the initial implementation. Review found travel-duration overflow and missing dependency handling; regression tests reproduced them and the assistant fixed both.
Rejected: the original overflow-prone travel comparison. The assistant reported that `make check` passed, including race and contract tests; budget, weather and Save remain unimplemented.

## 2026-12-05: group domain foundation (PA#3)
Tool: Claude Code.
Asked for: begin the group and Save work without publishing schedules before complete validation.
Kept: standalone in-memory group and cap operations and tests; unset personal caps remain distinct from zero.
Changed: no human rewrites. Authentication, durable storage, invitations and Save were deferred because their foundations are not present.
Rejected: implementing evaluator spending rules without the published specification. Parallel checks encountered ThreadSanitizer allocation failures; the final `make check` passed after implementation.

## 2026-12-05: two-person PA3 delivery plan (PA#3)
Tool: Claude Code.
Asked for: divide PA3 work between two members and describe integration boundaries.
Kept: a task plan with ownership, proposed interfaces, integration checkpoints, tests and submission requirements.
Changed: the plan treats missing evaluation materials as team-authored work based on the user's clarification; compatibility with a lecturer evaluator is unverified.
Rejected: assuming missing evaluator materials block all development.
