# Criteria 2 Parts 3, 5, 6, 7 Implementation Plan

**Branch:** `feat/pa5-criteria-2-3`
**Goal:** Complete the locally implementable portions of Criteria 2 parts 3, 5, 6, and 7 without weakening existing privacy, validation, or Save invariants.

## Global constraints

- Contracts and backend validation remain authoritative.
- Private drafts remain owner-only and invisible to the group before explicit Save.
- Manual and AI modes use the same backend schedule update and Save validation path.
- Holidays and weather are trusted backend data; the model cannot provide truth for either.
- Saved-plan editing uses optimistic versioning and current group membership; stale writes return HTTP 409.
- Every saved-plan update revalidates all V1–V5 rules before commit.
- No raw prompts, model output, credentials, account IDs, or secrets in logs/UI.
- No new dependency unless existing project facilities cannot support the change.
- Do not edit protected contract/generated/workflow files without explicit approval.

## Tasks

### Task 1 — Your places visit-map UI
- **Objective:** Expose the existing authenticated visit-map endpoint in the frontend.
- **Inputs:** Existing `GET /v1/me/visit-map`, place activity DTOs, map components.
- **Files:** `web/src/api.ts`, `web/src/screens/PlaceDetailScreen.tsx` or the smallest existing account/activity screen, translations, frontend tests.
- **Dependencies:** None.
- **Acceptance:** Authenticated user can load/render visited places on a map; empty and error states are explicit; unauthenticated users do not call protected endpoints; existing want-to-go/check-in/review behavior remains unchanged.
- **Suggested model:** Sonnet.

### Task 2 — Trusted holidays in planning
- **Objective:** Make public-holiday data available to planning/validation without trusting model-provided dates.
- **Inputs:** Existing holidays handler/data, agent runner/tool wiring, trip dates, validator boundaries.
- **Files:** Relevant `api/internal/holidays`, `api/internal/agentrunner`, `api/internal/agenthttp`, `api/internal/planvalidation` files and tests; do not edit generated API code.
- **Dependencies:** None; may share server-side planning interfaces with Task 3, so integrate sequentially.
- **Acceptance:** A planning request for a known holiday receives trusted holiday context or a deterministic holiday-aware planning signal; rainy-day behavior remains intact; tests cover a known holiday and a non-holiday; no model-supplied holiday truth is accepted.
- **Suggested model:** Sonnet.

### Task 3 — Manual/AI same validator integration coverage
- **Objective:** Prove and preserve that manual schedule updates and AI-produced schedules use the same backend validator and Save path.
- **Inputs:** Existing draft store validator, agent handler tests, manual schedule update tests.
- **Files:** `api/internal/drafts/*_test.go`, `api/internal/agenthttp/*_test.go`, and only production code if a real gap is proven by a failing test.
- **Dependencies:** Task 2 if holiday context changes validator inputs; otherwise independent.
- **Acceptance:** Tests show the same invalid schedule is rejected in both flows, the same valid schedule reaches Save, and manual mode never invokes the AI scheduler.
- **Suggested model:** Sonnet.

### Task 4 — Saved group-plan versioned editing backend
- **Objective:** Add explicit versioned editing of an existing saved group plan.
- **Inputs:** `draft_plans` schema, existing `Store.Save`/`Store.Update`, group membership store, validator, current error mapping.
- **Files:** `api/internal/drafts/store.go`, `api/internal/drafts/handler.go`, backend tests; handwritten route only unless contract ownership is separately approved.
- **Dependencies:** None, but must be completed before Task 5.
- **Acceptance:** Current group member can `PUT /v1/groups/{group_id}/plans/{plan_id}` with `{version, stops}`; backend checks membership and group ownership in transaction; revalidates V1–V5; success increments version atomically; stale version and serialization conflict return 409; non-member/unknown plan/invalid schedule map to documented statuses; private draft behavior is unchanged.
- **Suggested model:** Sonnet with reviewer check.

### Task 5 — Saved group-plan editor and conflict UX
- **Objective:** Add an explicit Save-only editor to `SavedPlanScreen` using the backend versioned update.
- **Inputs:** Task 4 endpoint, existing `ConflictDialog`, schedule editor patterns in `DraftScreen`.
- **Files:** `web/src/api.ts`, `web/src/screens/SavedPlanScreen.tsx`, focused pure frontend helpers/tests, translations only as needed.
- **Dependencies:** Task 4.
- **Acceptance:** User edits locally without autosave; explicit Save sends displayed version; success replaces base plan with returned version; 409 preserves local edits and shows conflict UI; “Use latest” is explicit; 422 violations are shown; no private draft route is opened.
- **Suggested model:** Sonnet.

### Task 6 — Full verification and evidence update
- **Objective:** Run repository checks and update project records honestly.
- **Inputs:** Tasks 1–5.
- **Files:** `AI-LOG.md`, `PA5.md`, `pa5-audit-report.html`, `.ai/tasks/.../plan.md`, ledger/progress file.
- **Dependencies:** All previous tasks.
- **Acceptance:** Relevant backend/frontend tests, lint/typecheck/fmt/generated checks pass; race limitation is reported if still environmental; docs distinguish local implementation from production verification; no unverified production claim is added.
- **Suggested model:** Sonnet.

## Confirmed interfaces after saved-plan architecture survey (2026-12-21)

- Frontend route `/groups/:groupId/plans/:planId` matches in `web/src/routeMatch.ts` and renders `SavedPlanScreen` through `App.tsx`.
- `SavedPlanScreen` loads `getSavedPlan(groupId, planId)` and `getGroup(groupId)`, keeps cloned `draftStops` in local state, and sends only explicit Save requests through `updateSavedPlan(groupId, planId, plan.version, draftStops)`.
- The frontend API uses the same encoded GET/PUT path: `/v1/groups/{group_id}/plans/{plan_id}` with `{version, stops}`.
- `drafts.Handler` registers the PUT route; `updatePlan` accepts positive versions and at most 100 stops, mapping stale/serialization conflicts to 409 and validator failures to 422.
- `Store.UpdatePlan` uses a SERIALIZABLE transaction, locks the plan and source draft, checks current group membership, validates group caps plus pinned/removed constraints, increments `version`, and retries SQLSTATE `40001` twice.
- Saved plans remain invisible until explicit draft Save; list/get/update all require current group membership.
- Confirmed scope limits: no title/metadata update endpoint, no add/remove/reorder stop UI, no catalog picker beyond the current place-ID input, and no production evidence is inferred from this survey.

## Execution order

1. Confirm all producer/consumer interfaces before implementation; no task may execute against an assumed saved-plan contract.
2. Task 1 and initial Task 2 exploration can be parallel, but production edits touching the same server planning interfaces must be sequential.
3. Complete Task 2, then Task 3.
4. Complete Task 4, review backend behavior, then Task 5.
5. Complete Task 6 only after all code tests pass.

## Execution status

Architecture interfaces are confirmed. Tasks 1–6 have already executed on `feat/pa5-criteria-2-3`; resume means verify and document the completed implementation, not reimplement completed tasks. The only environment-gated evidence is PostgreSQL integration/concurrency execution when `DATABASE_TEST_URL` is unset.

## Explicit non-goals

- No revision history, merge UI, edit locks, last-write-wins behavior, or automatic conflict resolution.
- No new reports/posts/companions features.
- No production deployment, Cloud Run verification, dashboard/SLO/alert evidence, or fabricated metrics.
