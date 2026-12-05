# PA3 backend and safety execution plan

Approved integration proposal: `.ai/tasks/pa3-interface-proposal.md`. Its routes are design targets, not changes to the existing PA2 contract. Backend ownership: `.ai/tasks/pa3-two-person-plan.md`. Existing markdown contracts and generated code must not be edited. Session actor identity must never originate in client/model-supplied actor IDs. No dependency without user approval. Work in small test-first slices, with separate human commits. Preserve shared data. The other member owns agent/UI/evaluator.

## Task B1 — secure session foundation
- **Objective:** Implement isolated server-side session token issuance, lookup and revocation; no public login endpoint or untrusted identity until account authentication is designed.
- **Inputs:** trusted authenticated actor, secure randomness, injectable clock for deterministic expiry tests.
- **Outputs:** minimal in-memory session store with opaque unpredictable tokens, expiry and revocation; clear in-memory lifetime limitation; focused tests.
- **Files:** new `api/internal/sessions/` files and tests only.
- **Dependencies:** none; no dependencies or changes to shared server wiring.
- **Acceptance:** tests cover distinct tokens, valid identity, missing/malformed/expired/revoked tokens and concurrent use; targeted and project checks run; no claim of durable authentication.
- **Suggested model:** Sonnet.

## Deployment decision

The user selected Render for the Go backend and PostgreSQL for durable application data, approved adding the pgx driver, and selected Docker for local development. Session tokens may remain in memory initially, so a server restart signs users out. Deployment, database provisioning and credentials are not yet configured.

## Task B2 — account authentication and HTTP sessions
- **Objective:** provide an authenticated, secure HTTP session tied to a real credential verification and persistent account store.
- **Inputs:** joint agreement on credential mechanism, secure deployment and persistence; B1.
- **Outputs:** login/logout and session middleware; no actor IDs treated as authenticated credentials.
- **Files:** `api/internal/sessions/`, focused auth storage and handlers, shared server wiring coordinated with member 2.
- **Dependencies:** B1; credential/storage design approval where a new dependency is needed.
- **Acceptance:** tests for invalid credentials, secure cookie flags, expiry, logout, missing session, session fixation and no secrets in responses. Restart persistence documented/tested.
- **Suggested model:** Sonnet.

## Task B3 — groups, invitations and caps
- **Objective:** authenticated, persistent group operations and invite links; only a member can change their own personal cap.
- **Inputs:** B2 authenticated session and approved persistence; existing `api/internal/groups/`.
- **Outputs:** group creation, invite issuance/redemption, group read, own cap change and group total operations.
- **Files:** `api/internal/groups/`, handlers, storage and tests; coordinated wiring.
- **Dependencies:** B2; agree invite expiry/replay semantics and precise API fixtures.
- **Acceptance:** two accounts join through an invite; expired/replayed/invalid invites rejected according to policy; cross-member caps and nonmember access denied; unset vs zero preserved and restart verified.
- **Suggested model:** Sonnet.

## Task B4 — private drafts and explicit confirmation
- **Objective:** private owner-scoped drafts with lifecycle and confirmation enforcement, without publishing unvalidated schedules.
- **Inputs:** B2–B3, final jointly agreed schema and agent boundary.
- **Outputs:** persisted versioned drafts, candidate confirmation and schedule-edit operations.
- **Files:** focused draft package/HTTP handlers and tests; coordinated wiring.
- **Dependencies:** B2–B3, joint fixtures and workflow semantics.
- **Acceptance:** direct access by another member or anonymous actor fails; scheduling before confirmation fails; pin/remove conflicts explicit; concurrency cannot overwrite silently; no draft is shared.
- **Suggested model:** Sonnet.

## Task B5 — deterministic costs and complete Save validation
- **Objective:** compute trusted costs and validate schema, place/item, hours, directed travel, budgets and rain before atomic Save.
- **Inputs:** existing `places.CheckSchedule`, catalog and travel matrix; trusted budget, member selections, weather, and documented spending semantics.
- **Outputs:** reusable cost/validator services and idempotent authenticated Save; named violations.
- **Files:** focused validator/cost and draft/store packages, handlers and tests.
- **Dependencies:** B3–B4 and agreed schedule/weather/evaluator semantics; no guessing where rubric is ambiguous.
- **Acceptance:** tests cover all rules including invented IDs, missing trusted data, overnight hours, directed travel, lowest cap, total, rain 60 vs >60, final user edits, unauthorized requests, duplicate and concurrent Save; direct invalid requests never publish.
- **Suggested model:** Sonnet, independent security review.

## Task B6 — integration and deployment handoff
- **Objective:** integrate agent/UI boundary and deliver backend handoff without publishing externally without explicit authorization.
- **Inputs:** B1–B5, member 2 implementation and approved runtime configuration.
- **Outputs:** documented routes, fixture examples, environment variable names only, test results and unresolved blockers.
- **Files:** coordinated server wiring, README, `.ai/tasks/pa3-backend-safety/` and `AI-LOG.md`.
- **Dependencies:** B1–B5, member 2 changes and deployment credentials/decisions.
- **Acceptance:** two-account end-to-end flow, offline suite, `make check`, clean-tree generation check where applicable; independent review and accurate handoff. No commit/push absent request.
- **Suggested model:** Sonnet.

## Status
- B1: implemented and independently reviewed; expired-session cleanup fixed with a regression test. Non-race Go tests passed; race verification failed to start due to ThreadSanitizer allocation failure. `make check` fails at fmt-check on existing CRLF checkout files, so B1 is not fully verified.
- PostgreSQL foundation: pgx v5.13.0 connection helper, Docker Compose local database and opt-in live success/failure tests implemented and passed; not yet wired to server. Independent review found startup diagnostics need a safe approach when wiring, without exposing credentials. `make check` remains blocked at existing CRLF formatting.
- B2: PostgreSQL account provisioning/verification and isolated HTTP session handlers implemented. Independent review found unknown-account timing leakage, addressed by dummy verification and a regression test; another review found no high-confidence high/medium HTTP security findings. Offline and local PostgreSQL tests passed; work-factor timing differences remain possible. HTTP handlers are not wired; rate limiting and migration execution remain unimplemented. Full make check has not passed.
- B3: authenticated group create/read, own personal cap, group total cap, invitation issuance and redemption are implemented and wired to startup. Invites are single-use with fixed 24-hour expiry. Isolated PostgreSQL HTTP tests verify membership authorization, zero/unset caps, expiry/replay, concurrent single-use redemption and rollback after membership insertion failure. Independent review found no confirmed defects. Non-race full suite passes; latest make check passes lint/format/vet but race execution fails Windows ThreadSanitizer allocation error 87.
- B5 foundations: standalone spending and weather checks implemented but not connected to Save. Spending treats unset caps as unlimited and applies the lowest set cap to group total provisionally; this policy needs integration agreement. Weather freshness is the caller's responsibility. B4 and B6 remain planned.
- Authenticated Save slice: implemented durable owner-only drafts, mandatory candidate confirmation, versioned edits, serializable/idempotent Save, group-only saved reads, session routes and runtime database configuration. Final persisted schedule is checked for schema, catalog items, hours, directed travel, per-member lowest personal cap, group total, admission selections, pins/removals and current weather. Startup applies migrations; existing manually provisioned schemas require ledger reconciliation. Account/group provisioning, rate limiting and public group management remain separate work.
- Verification: non-race suite including isolated PostgreSQL and HTTP lifecycle tests passes. Independent reviews found missing visitor/admission charges and serialization errors mapped to 500; regression tests reproduced and fixes addressed them. Latest make check passed lint, format and vet but race binaries failed Windows ThreadSanitizer allocation error 87. The user subsequently reported make check passed; the assistant has not independently rerun that successful check. No deployment/live weather request verified; B6 remains incomplete.
- Baseline: checkout formatting was repaired separately with .gitattributes. Do not weaken race checks to bypass Windows environment failures.
