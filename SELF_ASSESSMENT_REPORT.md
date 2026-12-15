# Self-assessment — PA#3

Submitted by:
- **23127122 — Nguyễn Duy Thịnh**
- **23127357 — Lê Anh Duy**
- **23127487 — Thôi Đặng Trường Thọ**

Total I claim: **85 / 100**

| Criterion | Max | I claim | Evidence |
|---|---:|---:|---|
| Search and groups on deployment | 20 | 18 | Deployment URL and four demo accounts are documented in `README.md` and `PA3.md`. Relevant implementation commits: `6426311` (shared place search), `890ee37` (authenticated group and invitation APIs), and `4d6daf4` (groups endpoint and membership-scoped tests). |
| Agent via seven tools | 25 | 22 | `api/internal/agentrunner/runner.go` and `runner_test.go`; commit `461818f` adds the bounded seven-tool loop and offline tests for the three limits. `README.md` identifies the model as `gemini-3.5-flash-lite` and documents the agent CLI. |
| Two confirmations | 15 | 10 | Draft and Save implementation: commit `e7a925f`; private unfinished-draft and saved-plan endpoints: commit `11de600`; end-to-end flow tests: commit `7e573ce`. |
| Backend validator | 20 | 17 | `api/internal/planvalidation/validation.go` and `validation_test.go`, added in commit `bc01f7b`; frozen weather loading and candidate eligibility are in commit `f39b18f`. |
| Agent CLI and first evaluation | 10 | 10 | CLI is documented in `README.md`; committed artifacts are `runs/dev/plans.jsonl`, `runs/dev/tool-log.jsonl`, `runs/dev/report.json`, and `runs/dev/report.txt`. The 12-request report records 0 budget violations, 0 schedule violations, 100% tool structure (120/120), p90 6.75 seconds, and at most 11 tool calls; result: PASS. |
| Tests first, one part per commit | 5 | 5 | Contract-test commit `f78f09e` (`test: contract tests (red)`); agent tests in `api/internal/agentrunner/runner_test.go` with commit `461818f`; validator tests in `api/internal/planvalidation/validation_test.go` with commit `bc01f7b`. |
| `AI-LOG.md` | 5 | 3 | `AI-LOG.md` is present at the repository root and records the AI-assisted work carried out during the project. |
| **Total** | **100** | **85** | |

## What I did not manage

The committed 12-request evaluation verifies the defined budget, schedule-violation, tool-structure, and execution-limit checks. It does not evaluate the subjective quality of the generated itineraries or the complete user-interface confirmation flow.

The project includes implementation and test coverage for drafts, group access, and saving. However, the CLI evaluation artifacts do not by themselves demonstrate the complete interaction from reviewing proposed places through confirming, editing, and saving a schedule. These behaviors are evaluated through the application workflow rather than the offline CLI evaluation.

## What I would do differently

I would keep the AI usage log updated while working on each part of the project. Recording the tools used, changes made, and suggestions accepted or rejected at the time would make the development process easier to trace and the final `AI-LOG.md` more precise.

I would also prepare and run end-to-end checks alongside each major feature, rather than relying mainly on implementation-level tests and the offline evaluation. This would make it easier to identify gaps between backend behavior, the user interface, and the complete group workflow earlier in development.
