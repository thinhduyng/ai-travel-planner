# PA3 backend and safety execution plan

Approved integration proposal: `.ai/tasks/pa3-interface-proposal.md`. Its routes are design targets, not changes to the existing PA2 contract. Backend ownership: `.ai/tasks/pa3-two-person-plan.md`. Existing markdown contracts and generated code must not be edited. Session actor identity must never originate in client/model-supplied actor IDs. No dependency without user approval. Work in small test-first slices, with separate human commits. Preserve shared data. The other member owns agent/UI/evaluator.

## Task B1 — secure session foundation
- **Objective:** provide isolated server-side session token issuance, lookup and revocation for the authenticated HTTP layer.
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
- **Outputs:** wired login/logout and session middleware; no actor IDs treated as authenticated credentials.
- **Files:** `api/internal/sessions/`, focused auth storage and handlers, shared server wiring coordinated with member 2.
- **Dependencies:** B1; credential/storage design approval where a new dependency is needed.
- **Acceptance:** tests for invalid credentials, secure cookie flags, expiry, logout, missing session, session fixation and no secrets in responses. Restart persistence documented/tested.
- **Suggested model:** Sonnet.

## Task B7 — repeatable demo-account provisioning
- **Objective:** create exactly four configured demonstration accounts through a repeatable, operator-only command without exposing passwords in source, command arguments or logs.
- **Inputs:** migrated PostgreSQL account table and four unique account IDs with distinct valid passwords supplied over standard input.
- **Outputs:** idempotent provisioning that creates missing accounts and never resets an existing password.
- **Files:** `api/internal/accounts/`, `api/cmd/provision-demo-accounts/`, focused tests and operator instructions in `README.md`.
- **Dependencies:** B2 account storage.
- **Acceptance:** malformed, duplicate, missing and extra accounts fail before writes; passwords are distinct, hashed and never printed; rerunning does not change existing credentials; provisioning can recover after a partial failure.

## Task B8 — login rate limiting
- **Objective:** bound repeated login attempts without external dependencies or trusting forwarded client-IP headers.
- **Inputs:** syntactically valid login requests and the connection's `RemoteAddr`.
- **Outputs:** a bounded in-memory per-client-and-account limiter allowing five attempts per 15-minute window; each client may occupy at most 16 active account entries in the shared 4,096-entry table. Blocked attempts receive `429` and `Retry-After`.
- **Files:** `api/internal/authhttp/` and focused tests.
- **Dependencies:** B2 login handler.
- **Acceptance:** deterministic tests cover the limit, window expiry, successful-login reset, malformed requests not consuming attempts, bounded storage and concurrency; no credentials or provider details enter responses or logs.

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
- B1: implemented and independently reviewed; expired-session cleanup fixed with a regression test. Non-race Go tests passed. Windows race verification has intermittently failed to start with ThreadSanitizer allocation error 87; do not weaken the race checks.
- PostgreSQL foundation: pgx v5.13.0 connection helper, Docker Compose local database and opt-in live success/failure tests are implemented. The server opens PostgreSQL and applies startup migrations when `DATABASE_URL` and `PUBLIC_ORIGIN` are configured; production deployment remains unverified.
- B2: PostgreSQL account credential verification, HTTP login/logout and session middleware are implemented and wired at startup. Unknown-account timing was addressed with dummy verification.
- B3: authenticated PostgreSQL group create/read, group-cap update, self-only personal-cap update, and invitation create/join routes are implemented and wired. Invites are single-use with a fixed 24-hour expiry. Isolated PostgreSQL HTTP tests cover authorization, expiry/replay, concurrent redemption and rollback after failed membership insertion.
- B5: spending and weather checks are integrated into final Save validation using the documented lowest-personal-cap and group-total rules. Trusted forecast data is loaded by the backend; live deployment behavior remains unverified.
- Authenticated Save slice: durable owner-only drafts, mandatory candidate confirmation, versioned edits, serializable/idempotent Save, group-only saved reads, session routes and runtime database configuration are implemented. Save revalidates the final schedule, keeps it private until explicit Save, and exposes saved plans to group members only. Startup applies migrations; reconcile existing manually provisioned schemas with the migration ledger before enabling it.
- B7: `api/cmd/provision-demo-accounts` reads exactly four unique credentials from stdin, creates missing accounts without replacing existing password hashes, and applies the accounts migration. Input decoding, validation-before-write, password hashing, idempotency and partial-failure retry have focused tests.
- B8: login throttling allows five validly-shaped attempts per client-address/account pair per 15-minute window. Successful authentication clears the pair's counter; storage is bounded, forwarded-IP headers are ignored, and blocked responses include `429`/`Retry-After`. Deterministic expiry, reset, malformed-input, capacity and concurrency tests are in place.
- B6: agent/UI integration, deployment and handoff remain incomplete. There is no agent-generation endpoint, `/me` profile endpoint or persisted interests store; drafts do not preserve agent tool/repair/timing counters. Render/PostgreSQL deployment and live weather retrieval have not been verified.
- Verification: the latest review passed targeted account/auth tests, live PostgreSQL account tests and the full non-race suite including PA2 contract tests. `make check` passed lint, format and vet but race execution failed with Windows ThreadSanitizer allocation error 87; the quality gate remains incomplete and race checks were not weakened. Render deployment and live weather retrieval were not verified.
- Baseline: checkout formatting was repaired separately with .gitattributes. Do not weaken race checks to bypass Windows environment failures.
