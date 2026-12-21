# PA5 blockers implementation plan

## Scope

Resolve repository-verifiable blockers without inventing production evidence or implementing a speculative second product. Existing PA3 contracts and generated API remain unchanged. Product flows absent from both API and UI are tracked as explicit gaps, not represented by placeholder routes.

## Task 1: Account roles and authorization boundary

- **Objective:** Persist `member`, `business`, and `admin` roles, carry the trusted role through login/session context, provision the four demo accounts with explicit roles, and test role-aware authorization.
- **Input requirements:** Existing account migration, auth verifier/session APIs, demo account JSON, server route policy. Keep existing accounts valid through a safe migration default.
- **Expected output:** Named migration; role-aware account creation/verification; demo provisioning role input and validation; role-aware actor context/middleware; explicit tests for persistence, provisioning, login, and allowed/denied role checks. No role is granted access to an endpoint whose product behavior does not exist.
- **Relevant files:** `api/internal/accounts/001_accounts.sql`, new account migration, `api/internal/accounts/accounts.go`, `demo.go`, `api/cmd/provision-demo-accounts/*`, `api/internal/authhttp/*`, `api/internal/sessions/*`, `api/internal/server/*`, relevant tests, demo JSON and README.
- **Dependencies:** None. Must preserve existing member-only flows and PA2 contract.
- **Acceptance criteria:** Existing DB rows migrate to `member`; four demo records have explicit distinct role coverage; login exposes trusted role only server-side; protected role checks return documented 403 envelope; tests cover each role and non-role access; no account IDs/passwords enter model/provider logs.
- **Suggested model:** Sonnet implementation, reviewer afterward.

## Task 2: Production agent telemetry

- **Objective:** Preserve runner metadata at the HTTP boundary and emit privacy-safe structured run/request/tool/model/validator events with an opaque correlation ID.
- **Input requirements:** `agentrunner.Meta`, `agenthttp.DetailedRunner`, Gemini usage metadata, draft Save lifecycle, existing logging conventions and PA5 rubric.
- **Expected output:** A minimal telemetry interface/sink (default structured logger; test sink available), opaque run/request IDs, run start/completion/failure events, tool/model usage and durations where available, validator/save outcome correlation, and tests proving no sensitive identifiers or tool arguments are logged.
- **Relevant files:** `api/internal/agentrunner/runner.go`, `limits.go`, `gemini.go`, `api/internal/agenthttp/types.go`, `handler.go`, draft Save handler, server request boundary, tests, observability docs.
- **Dependencies:** Task 1 only if actor context is needed; otherwise independent. Do not add an external telemetry dependency without approval.
- **Acceptance criteria:** Production agent requests produce queryable structured records; metadata is not discarded; failures and successful runs are correlated; tests are offline and provider-free; evidence still distinguishes code instrumentation from verified Cloud Run dashboard/SLO/alert data.
- **Suggested model:** Sonnet implementation; reviewer for privacy/correctness.

## Task 3: Product-scope audit and PO decision record

- **Objective:** Make the status of required PA5 flows unambiguous and prevent unsupported claims.
- **Input requirements:** PA5 rubric, final project brief, current API router and web router.
- **Expected output:** A concise matrix listing want-to-go/check-in/visit map/review, holidays, incident reports/run logs, posts/promotions/approval/likes/comments, and companions as implemented, absent, or explicitly approved cut. Only a real product-owner decision may mark a flow as cut.
- **Relevant files:** `docs/pa5/*`, `docs/ai_travel_planner_final_project_brief.md`, `docs/pa3/final_project_milestones_features_and_rubrics_23ktpm1.md`, router/UI references.
- **Dependencies:** None.
- **Acceptance criteria:** No feature is marked complete without route/UI evidence; no fabricated PO decision, production result, or external link.
- **Suggested model:** Haiku/Sonnet documentation review.

## Task 4: Release and submission artifacts

- **Objective:** Add a build version surface and make PA5 submission documents honest and reproducible.
- **Input requirements:** Current server startup/build, frontend footer, Cloud Run evidence, templates, actual git/tag/deployment state.
- **Expected output:** Build SHA exposed through a public version endpoint or footer, tests for the endpoint; root `PA5.md` and PA5 self-assessment/evidence index updated only with verified values; deployment evidence distinguishes a real git tag from an evidence label.
- **Relevant files:** `api/internal/server/server.go`, `api/cmd/server/*`, `web/src/components/Layout.tsx`, `SELF_ASSESSMENT_REPORT.md`, new root `PA5.md`, `evidence/pa5/*`, `docs/pa5/*`.
- **Dependencies:** Build SHA injection must be defined before deployment. Video URL, tag, production metrics and Cloud Monitoring values require human verification and remain placeholders until supplied.
- **Acceptance criteria:** Local build/version tests pass; docs do not claim unverified deployment/tag/video/metrics; root submission files reference evidence paths and list outstanding manual checks.
- **Suggested model:** Sonnet implementation; human supplies production facts.

## Validation

1. Run targeted Go tests for touched packages.
2. Run `make check` and report any environment failure without claiming success.
3. Run frontend typecheck/build if the footer/version surface changes.
4. Inspect diff for generated-contract, secret, evidence, and unrelated-file changes.
5. Append an honest PA5 entry to `AI-LOG.md`.
