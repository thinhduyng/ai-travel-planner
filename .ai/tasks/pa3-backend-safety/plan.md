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

## Task B9 — authenticated profile and interests
- **Objective:** expose the current authenticated account and persist its interests for the UI and the agent's `get_profile` tool.
- **Inputs:** actor ID from `authhttp.Actor`; no actor ID accepted in the request body or path.
- **Outputs:** `GET /v1/me` returns `{id, interests}`; `PUT /v1/me/profile` replaces the caller's interests. Missing profile rows read as an empty list.
- **Files:** new `api/internal/profiles/` storage/migration and `api/internal/profilehttp/`; startup migration/wiring; OpenAPI, TypeScript DTOs and integration handoff.
- **Dependencies:** B2 authenticated sessions and the accounts table.
- **Acceptance:** PostgreSQL stores profile rows by account ID; interests are trimmed, nonempty, unique, at most 10 entries and at most 30 Unicode characters each. Tests prove identity is session-derived and another account's profile cannot be read or changed.

## Task B10 — authenticated agent generation boundary
- **Objective:** expose candidate creation and confirmed-schedule generation through session-authorized HTTP routes, injecting trusted tools and translating participant IDs to per-run opaque aliases.
- **Inputs:** the existing group, profile, draft, catalog, matrix, weather and validator services plus an injected runner; the runner implementation is teammate-owned.
- **Outputs:** `POST /v1/groups/{group_id}/agent/candidates` creates a private draft from 8–12 trusted candidates; `POST /v1/drafts/{draft_id}/agent/schedule` updates only a confirmed `schedule_pending` draft at its expected version. Neither route calls Save.
- **Files:** new `api/internal/agenthttp/`; server options/wiring; OpenAPI, TypeScript DTOs and integration handoff.
- **Dependencies:** B3, B4/B5 and B9; agree the `Runner` interface with the teammate before their runner is plugged in.
- **Acceptance:** actor/group/draft authorization is server-derived; runner inputs and tools contain aliases, never account IDs; returned aliases are mapped back only in the backend; untrusted candidate IDs/aliases and stops outside requested Vietnam-local dates/hours are rejected; concurrent/stale updates conflict; nil runner returns 503; fake-runner tests cover both routes.
- **Trip request:** 1–7 consecutive ISO dates, daily start/end `HH:MM` (`end > start`), and a catalog `start_place_id`. The schedule route receives the same trip request because the existing draft schema does not persist trip constraints.

### Implementation sequence for B9/B10
1. **Profiles storage (RED/GREEN):** add `profiles.Profile`, `Reader`, SQL `Store.Get` and `Store.ReplaceInterests`, plus `profiles.Migration` creating an account-FK profile table with non-null JSON interests. First test normalization (trim, 1–10 nonempty unique values, <=30 Unicode characters), empty-row reads and updates; identity is always the caller-supplied trusted actor ID.
2. **Profile HTTP (RED/GREEN):** add `profilehttp.Handler` with `Me` and `UpdateProfile`; strict bounded JSON, `authhttp.Actor`, contract-shaped errors, and `GET /v1/me` / `PUT /v1/me/profile`. Wire profile handler and migration through `server.Options` and `cmd/server/backend.go`; test missing session, spoofed actor fields, invalid interests and successful read/update.
3. **Agent contracts/tools (RED/GREEN):** add `agenthttp.Runner`, `Tools`, `TripRequest`, `CandidateRun`, `ScheduleRun`, and alias-only stop/selection DTOs. Implement scoped tools backed by catalog, matrix, profile store and `planvalidation.Service`; alias lookups may reach account IDs only inside the server-owned adapter. Test alias/profile translation, catalog lookup, spending and validation without exposing IDs.
4. **Agent routes (RED/GREEN):** add authenticated POST routes for group candidate creation and draft schedule generation. Candidate generation requires authorized group membership and returns 8–12 unique `Catalog.Candidates` IDs before private draft creation. Schedule generation requires draft owner, `schedule_pending`, matching version and valid trip; map only valid aliases back to member IDs and call `Drafts.Update`. Never call `Save`. A nil runner returns safe 503. Fake-runner tests cover access denial, invalid runner output, aliases, stale versions, state gates and private persistence.
5. **Compatibility artifacts:** update `server.New`, integration OpenAPI/TypeScript/README/handoff, and `AI-LOG.md`; document that the real runner remains unconnected until the teammate implements `agenthttp.Runner`. Run targeted Go tests, then `make check`; report any Windows race-test limitation accurately.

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
- B9: complete. `/v1/me` and `/v1/me/profile` use the authenticated session actor; interests persist in `account_profiles`, and malformed or client-supplied identity data is rejected.
- B10: the authenticated candidate and confirmed-schedule routes, scoped tools, and injectable `agenthttp.Runner` boundary are implemented. The teammate's concrete runner is absent, so the routes safely return 503 until one is injected. No route calls Save; generated schedules remain private.
- B6: remaining integration work includes wiring the teammate-owned runner, persisting/enforcing agent tool/repair/timing counters, completing UI/model integration and deployment. OpenAPI semantic validation has passed, TypeScript DTO compilation now passes, and live Open-Meteo retrieval was exercised through the local backend. Render deployment and the actual proxy client identity remain unverified.
- Verification: on 2026-12-05, `make check` passed lint, formatting, vet, race-enabled unit tests and PA2 contract tests with live PostgreSQL tests enabled against an isolated password-authenticated database. See the operational follow-up below for provisioning and two-account HTTP evidence.
- Baseline: checkout formatting was repaired separately with .gitattributes. Do not weaken race checks to bypass Windows environment failures.

## Operational verification follow-up (2026-12-05)

- **#2 TypeScript DTOs — verified:** `npx --yes --package=typescript tsc --noEmit --target es2020 docs\integration\pa3-v1\types.ts` completed successfully without adding a repository dependency.
- **#4 Demo provisioning — verified locally, not against deployment:** on a disposable PostgreSQL instance, the command created four synthetic accounts, then created zero on a rerun with different passwords. The original credentials still logged in (204); a changed password was rejected (401). No production database was configured or touched.
- **#5 Render throttling identity — blocked pending deployment:** no Render URL/configuration was available, so deployed `RemoteAddr` and shared limiter capacity could not be measured. Render documentation confirms load-balancer forwarding and TLS termination but does not establish a trusted client-IP header contract. The limiter continues to use `RemoteAddr` and ignore forwarded headers; do not change this until the actual proxy behavior is verified.
- **#6 Live weather — verified locally:** a direct HTTP schedule update for an outdoor catalog place exercised the backend's Open-Meteo provider and returned no forecast/rain violation for the requested hour. Missing forecast behavior is covered by the passing plan-validation tests; deployment weather remains unverified.
- **#7 Two-account HTTP flow — verified locally:** synthetic Alice/Bob accounts completed login, session-derived profiles, group creation, invitation/join, group and self-only personal caps, private draft access denial, candidate confirmation, invalid Save rejection (422), valid Save (200), idempotent duplicate Save and member-only saved-plan read (200).
