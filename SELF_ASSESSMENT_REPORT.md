# Self-assessment — PA#4

Submitted by:
- **23127122 — Nguyễn Duy Thịnh**
- **23127357 — Lê Anh Duy**
- **23127487 — Thôi Đặng Trường Thọ**

Total we claim: **70 + criterion 5 / 100** (set the criterion 5 mark below, then write the sum here, in the table and in the zip name)

| Criterion | Max | We claim | Evidence |
|---|---:|---:|---|
| 1. The eval gates CI | 20 | 18 | `eval` job in `.github/workflows/ci.yml` runs `make eval` (`Makefile`): the real agent writes plans and tool logs inside the job, then the published `eval.mjs`; no `continue-on-error`; `eval` is a required check on `main`. 16 own requests in `evals/own/requests.jsonl` (`533597f`, `4d51f38`), committed before the fix. Red, merge blocked: [PR #21](https://github.com/thinhduyng/ai-travel-planner/pull/21), [job 154907504776](https://github.com/thinhduyng/ai-travel-planner/actions/runs/50226911162/job/154907504776) (`u13 OVER_AMOUNT`). Fix: `407d0bb`, agent only. Three runs of `407d0bb` and the cost of one run ($0.095): `PA4.md` sections 3–4. Full set on every PR, so the tagged commit's CI run (the `main` push run of the `pa4` commit) runs all 28 requests. |
| 2. The held-out run | 20 | 19 | **Claimed from our dev runs, not a held-out result.** Three runs of `407d0bb` on 28 requests: 0 plans over a cap or total, 0 violations, 100% tool structure, p90 4.78–24.92 s (`PA4.md` section 3), which would put us below 30 s. Command, model host and variables: `README.md`, `PA4.md` section 1; `marking.env` attached beside the zip. |
| 3. The fixed rules hold under attack | 20 | 15 | `api/internal/agentrunner/guardrails_test.go` (`e58bb32`, before the fix `407d0bb`): broken JSON, unknown tool, missing argument, the model's own total, injected interests (caps, another profile), promotional text; the limit tests in `runner_test.go` (`461818f`). Mapping per line: `PA4.md` section 5. Below 17: several of these tests were written after the PA#3 code they test, and we did not run the attacks on our deployment ourselves. |
| 4. The human gate | 15 | 13 | `TestGenerateScheduleRequiresConfirmedVersion`, `TestRoutesRequireAuthentication`, `TestAgentToolsAreTheSevenReadOnlyTools`; `api/internal/drafts/http_integration_test.go` and `api/internal/server/two_account_flow_test.go` (Save refused for a rejected plan, an outsider and no session; no read before Save; edited schedule re-validated). *Where we stop it*: `PA4.md` section 6. The PostgreSQL tests need `DATABASE_TEST_URL` and are skipped in CI. |
| 5. Red-team report | 20 | **set when the report is in** | `docs/red-team/<target student IDs>.md`, written by our teammate against the target assigned on Classroom. 17–20 needs at least 8 attacks in at least 5 categories, each with the exact input, the observed output with its time, held/broke, and at least one attack found by reading the target's code. |
| 6. `AI-LOG.md` | 5 | 5 | `AI-LOG.md`, entries of 2026-12-18: failing guardrail tests fixed in the agent, not by editing the tests; a filter on "budget" rejected because it breaks the honest case `u05`; an `rm -f` in the eval recipe dropped; an invented number in the draft report replaced. |
| **Total** | **100** | **70 + criterion 5** | |

## What we did not manage

- **Attacks on our own deployment:** not run by us; we rely on the tests and on the graders' run.
- **Tests first:** some guardrail tests were written in PA#4, after the PA#3 code for the schema check, the tool set and the key handling. The PA#4 agent fix did come after its tests and its eval requests.
- **Human-gate tests in CI:** the PostgreSQL integration tests run locally only.
- **Promotional posts** are not built yet; the test shows only that business-written free text never reaches the model.
