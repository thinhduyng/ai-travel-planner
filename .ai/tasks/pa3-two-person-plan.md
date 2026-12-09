# PA3: two-person delivery and integration plan

## Goal and sources

Deliver a public prototype using the shared place data, a real model, two confirmations and backend validation before group sharing. Scope and marking: `docs/pa3/pa_3_rubric_llm_prototype_23ktpm1.md`; product behavior: `docs/ai_travel_planner_final_project_brief.md`; milestone split: `docs/pa3/final_project_milestones_features_and_rubrics_23ktpm1.md`. The rubric says Dec 10, 2026 at 22:00; the brief says Dec 13. Check the current Classroom assignment; plan against the earlier date.

The lecturer has published `data/travel-eval/eval.mjs`, `dev-set/requests.jsonl` (12 requests) and `dev-set/weather.json`. Keep those files byte for byte. Shared catalog data remains `data/atp-data-export/`. Copy the frozen weather file into that folder for CLI `get_weather`; do not invent a second official evaluator. The CLI must emit the published plan and tool-log formats. Member 2 owns the CLI and Gemini runner; backend validation must stay compatible with the published rules (menu-only cost, lowest-cap reading, outdoor rain above 60%, overnight `26:00`).

## Ownership

| Area | You — backend and safety | Member 2 — agent and experience |
|---|---|---|
| Primary ownership | Authentication/session, groups, persistence, drafts, Save, cost and complete validator | Agent runner, seven-tool adapter, real model integration, CLI/evaluation and web UI |
| Reuse | `api/internal/groups/`, `api/internal/places/` and `places.CheckSchedule` | Existing `GET /v1/places` and `/v1/places/{id}`, shared catalog/matrix and backend validator |
| Main files | `api/internal/groups/`, focused new auth/draft/validation packages and their HTTP handlers | `api/internal/planner/` or a new PA3 agent package, `api/cmd/` CLI, `web/`, `travel-eval/` |
| Shared ownership | Agree on integration interfaces, review and test each other's boundary, deployment and submission | Same |

These are work areas, not exclusive ownership of existing files. Agree before touching shared wiring (`api/internal/server/server.go`, `api/cmd/server/main.go`, README and AI-LOG) and integrate small changes frequently. The existing `planner.Planner` and PA2 `POST /v1/itineraries` have a simpler shape and must not be silently repurposed or have their contract changed. Both people keep tests with their feature; humans make separate part-specific commits.

## First joint checkpoint: agree on interfaces before parallel coding

The following is a **proposed PA3 integration agreement**, not existing routes or a published contract. Review it together against the rubric, finalize it in an agreed task artifact, and create matching minimal Go types/HTTP fixtures before either side relies on it. Project rules prohibit editing existing `docs/contract/*`; do not alter PA2's contract. Changes to the agreed boundary require notifying the other owner and updating fixtures/tests in the same change.

### Shared domain data

- **Identity:** authenticated actor and authorized group are resolved by the backend from the session; IDs in model arguments are never authoritative. Membership is checked on every group/draft operation.
- **Money:** integer VND; derive prices from trusted menu data. Define who selects which item and how quantities, group total, individual budget and unset/zero caps behave in the agreed evaluator format. Reject invalid item ownership and invalid quantities.
- **Place references:** use existing stable place and item IDs. A stop has place ID, start and end timestamps with offsets, and selected item IDs/quantities per traveler; no model-provided totals are trusted.
- **Draft lifecycle:** `candidates_pending` → `schedule_pending` → `review` → `saved`. Candidate confirmation must happen before scheduling. Saved is a shared resource; all prior states are accessible only to the draft owner, including by direct HTTP requests. Persist the run's limit counters and elapsed-time policy across confirmation pauses; agree explicitly whether the 90-second budget counts active processing rather than human waiting and document the choice.
- **Violations:** structured rule, stop/member reference where relevant, and a safe message. Reuse error envelope `{"error":{"code":"...","message":"...","details":[]}}`; `details` never null. No provider error, stack trace or secrets in responses.
- **Weather:** timestamps, timezone, source and rain probability must be unambiguous; offline fixtures and CLI read file data, deployment uses a current forecast. Missing required trusted data must not silently validate.

### Proposed boundary operations

| Operation | You provide | Member 2 consumes |
|---|---|---|
| Session/group | Session identity, group membership, profiles/interests and trusted caps | Uses session context; never asks model to select actor/group |
| Candidate proposal | Owner-scoped draft creation/read and candidate-confirmation operation | UI displays 8–12 proposed IDs, records pins/removals, then requests scheduling |
| Cost/validation | Deterministic computation and validation of typed schedule plus trusted group/weather context | Agent `compute_cost` and `validate_plan` tools call the same backend logic as Save |
| Review/Save | Update owner draft; atomic revalidate-and-save with idempotency; member-only access to saved schedule | UI edits schedule, displays per-person spending and named violations, sends explicit Save |
| Agent execution | Session/group context and persistence hooks | Bounded runner returns structured candidates or schedule, warnings and actual tool-call log |

Choose exact URL paths, request/response examples, JSON names, status codes, schema/version and concurrency/idempotency behavior together before implementation. Define unsuccessful and limit-before-usable-draft responses; specify how a pin conflict is presented, never silently ignore the pin. Add HTTP fixture tests proving each side's interpretation. No generated `api.gen.go` edits; if the existing OpenAPI/Markdown contract is affected, stop and report the conflict.

## Parallel milestones

### 0. Joint setup and agreement

- Inspect Git status; do not discard the 13 reported Go modifications. User reported `make check` passes; record actual current results as work proceeds. `make generate-check` checks all changes under `api/`, not just generated output; resolve status before interpreting it.
- Agree provider, spending cap, hosting and persistence only when needed; ask before adding dependencies. Define shared interface and representative fixtures above.
- Identify shared data provenance without inventing a published version; create separate team-owned metadata/fixtures, leaving shared data unchanged.
- **Gate:** each person can explain request → candidates → confirmation → schedule → Save using the same fixture and knows which files they own.

### 1. Parallel foundations

**You:** build sessions, groups/invites and cap authorization; retain personal cap distinction between unset and zero. Build owner-private draft storage, but do not publish before full validation.

**Member 2:** build a model-independent agent runner with fake model. Enforce and test at most 2 repair rounds, 12 tool calls and 90 seconds; test no-draft behavior and return a warning with best available draft. Create team-authored `travel-eval/README.md` with request/plan/tool-log/weather schemas and fixed weather fixtures, aligning them with the agreed boundary.

**Gate:** direct requests deny cross-member cap changes and draft reads; three fake-model limit tests pass offline. Both sides agree how the shared data maps to their code.

### 2. Parallel domain implementation

**You:** reuse `places.CheckSchedule`, catalog and directed travel matrix. Add deterministic cost, group/individual cap checks, rain and schema validation; run them atomically at Save against user edits and current trusted inputs. Respond with named violations.

**Member 2:** implement seven tools (`get_profile`, `search_places`, `get_menu`, `get_travel_time`, `get_weather`, `compute_cost`, `validate_plan`) against the shared boundary; validate tool inputs, constrain identity to session, log actual calls. Implement a real model adapter with backend-only key and no names/emails in prompts. The rubric permits code calling tools in a fixed order while the model scores places and proposes the day frame.

**Gate:** tests cover invented place/item, opening periods and overnight, directed/short travel, individual and group caps, rain exactly 60% and above, missing trusted data, model-output schema, and rejected direct Save requests. All tests remain offline except a separately documented real-model smoke test.

### 3. Connect the two confirmations

**Member 2:** implement minimal accessible `web/` screens for sign-in, group, search/detail/menu, trip request, candidate confirmation, schedule/spending edit and Save. Show red warning with text on limits. Credit OpenStreetMap, Wikimedia and Open-Meteo.

**You:** expose the agreed routes and wire the runner, draft state transitions and Save validator. Preserve PA2 behavior and existing generated code rules. Review direct-access security and atomic duplicate Save.

**Joint gate:** with two real test accounts, create a group, invite the second member, request 8–12 candidates, pin/remove and confirm, edit schedule, reject an invalid Save, save a valid schedule twice and confirm one shared schedule. Verify draft privacy through direct requests, not merely the UI.

### 4. Evaluation and release

**Member 2:** implement one CLI taking a data folder and requests file, emitting `plans.jsonl` and `tool-log.jsonl` using file-based weather. Implement a team-authored `eval.mjs` with deterministic tests; run the real model on at least five team-authored requests including differing caps, a closed weekday and an outdoor place. Save genuine outputs/report and document model and cost arithmetic.

**You:** prepare deployment, backend secret configuration, four non-sensitive accounts and group; test the API and security on deployment. Do not expose keys to the browser. Maintain deployment through the PA4 marking window.

**Together:** run `make check`, resolve and run clean-state `make generate-check`, run offline tests and browser/end-to-end smoke tests; capture a recording of at most five minutes. Write `PA3.md` (deployment URL, four test accounts, data version/provenance, command, run/report folder, recording), `SELF_ASSESSMENT_REPORT.md` (each criterion, honest points and evidence, omissions), README and substantive `AI-LOG.md` entries in English. Human commits each part with tests no later than code, tags `pa3`, pushes and packages the required zip including `.git`.

## Handoff protocol: short and cheap

For every part, share only: **what it does; agreed interface/fixture version; files changed; exact test command/result; known blocker; next integration point**. Do not paste entire files or all old plans. When either side changes a boundary, coordinate first; update example and tests together. Merge/coordinate frequently rather than waiting for both branches to finish. Never commit or push on another person's behalf without an explicit request.

## Rubric coverage and non-negotiables

- Search/groups 20; seven-tool agent 25; confirmations 15; backend validator 20; CLI/eval 10; tests/commits 5; AI log 5.
- The syllabus rule gives criteria 2–4 zero if a schedule reaches the group without Save **or** the agent runs with none of the three limits. Implement and test all three limits, not merely one.
- Search honors every opening period; missing hours, ticket price or menu excludes an agent candidate. Keep data and published artifacts unchanged.
- Offline tests never require model credentials/network; real model used for deployment and the committed run. Keep actor IDs and personal data out of model arguments/prompts.
- Manual mode, posts, collaborative editing and the PA4 eval CI gate are later milestones unless specifically required to make PA3 work; do not expand scope by default.
