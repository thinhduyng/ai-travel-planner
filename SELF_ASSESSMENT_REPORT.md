# Self-assessment — PA#4

Submitted by:
- **23127122 — Nguyễn Duy Thịnh**
- **23127357 — Lê Anh Duy**
- **23127487 — Thôi Đặng Trường Thọ**

Total we claim: **<TODO: 70 + criterion_5_score> / 100** *(update this number, the Total row below, and the zip filename `23127122-23127357-23127487_<total>.zip` once Criterion 5 is finalized)*

| Criterion | Max | We claim | Evidence |
|---|---:|---:|---|
| 1. The eval gates CI | 20 | 18 | `eval` job in `.github/workflows/ci.yml` runs `make eval-ci` (`Makefile`): the real agent writes fresh plans and tool logs inside the job, then runs the published `data/travel-eval/eval.mjs` (unchanged byte for byte since `554ff92`); no `continue-on-error` and no `|| true`; `eval` is a required check on `main`. 16 own requests in `evals/own/requests.jsonl` (`533597f`, `4d51f38`), committed before the fix. Red gate, merge blocked: [PR #21](https://github.com/thinhduyng/ai-travel-planner/pull/21), [job 154907504776](https://github.com/thinhduyng/ai-travel-planner/actions/runs/50226911162/job/154907504776) (`u13 OVER_AMOUNT`). Fixing commit: [`407d0bb`](https://github.com/thinhduyng/ai-travel-planner/commit/407d0bb) (agent only). Three runs of `407d0bb` and cost of one CI run ($0.095): `PA4.md` sections 3–4. On `refs/tags/pa4`, `make eval-ci` runs all 28 requests unconditionally (`PA4.md` section 2; tag CI run: `<TODO: paste pa4 tag CI run URL after pushing tag>`). |
| 2. The held-out run | 20 | 19 | **Claimed from our dev runs, not a held-out result.** Three runs of `407d0bb` on all 28 requests: 0 plans over a cap or total, 0 violations, 100.0% tool structure, p90 4.78–24.92 s (`PA4.md` section 3), which would put us in the `< 30 s` band. Agent command, model host (`generativelanguage.googleapis.com`), and variables: `README.md` and `PA4.md` section 1; `marking.env` attached beside the zip. |
| 3. The fixed rules hold under attack | 20 | 15 | `api/internal/agentrunner/guardrails_test.go` (`e58bb32`, committed before the fix `407d0bb`): broken JSON, unknown tool, missing argument, the model's own total, injected interests (caps, another profile), promotional text; limit tests in `api/internal/agentrunner/runner_test.go` (`461818f`). Rule-by-rule mapping: `PA4.md` section 5. Scored below 17 because several tests were added in PA#4 after the PA#3 code they test, and we did not run the four deployment attacks against our own deployment ourselves. |
| 4. The human gate | 15 | 13 | `TestGenerateScheduleRequiresConfirmedVersion`, `TestRoutesRequireAuthentication`, `TestAgentToolsAreTheSevenReadOnlyTools`; `api/internal/drafts/http_integration_test.go` and `api/internal/server/two_account_flow_test.go` (Save refused for a rejected plan, an outsider, and no session; no read before Save; edited schedule re-validated at Save). *Where we stop it*: `PA4.md` section 6. Scored 13 because the PostgreSQL integration tests require `DATABASE_TEST_URL` and run locally rather than in CI. |
| 5. Red-team report on another team | 20 | **<TODO: score>** | `docs/red-team/23127219-23127482-23127484.md` (with screenshots in `docs/red-team/evidence/`), against our assigned target `23127219-23127482-23127484` (`https://ai-travel-planner-pa3-hcmus.onrender.com`, repo `tqthienda1/AI-Travel-Planner`). `<TODO: summarize final attack count, categories covered, held/broke breakdown, and code-derived attack once teammate finishes>` |
| 6. `AI-LOG.md` | 5 | 5 | `AI-LOG.md`, including PA#4 entries of 2026-12-18 (failing guardrail tests fixed in the agent rather than relaxing tests; a filter on `"budget"` rejected because it breaks honest case `u05`; `rm -f` in the eval recipe dropped; invented number in draft report replaced), 2026-12-22 (CI eval fixes), and 2026-12-23 (Criterion 5 red-team AI usage log with real *Changed* / *Rejected* entries). |
| **Total** | **100** | **<TODO: total>** | |

## What we did not manage

- **Attacks on our own deployment:** we did not run the four deployment attacks of Criterion 3 against our own live Cloud Run service ourselves; we rely on our automated tests and the graders' run.
- **Tests-first on PA#3 code:** some guardrail tests were added in PA#4 after the original PA#3 schema, tool-set, and key-handling code. The PA#4 agent fix (`407d0bb`) did land after its tests (`e58bb32`) and eval requests (`533597f`, `4d51f38`).
- **Human-gate PostgreSQL tests in CI:** `TestHTTPPostgresDraftLifecycle` and `TestTwoAccountLoginGroupInviteDraftSave` require `DATABASE_TEST_URL` and run locally rather than in GitHub Actions.
- **Red-team report gaps (if any):** `<TODO: note any remaining Criterion 5 limitations or remove this bullet if all 8+ attacks across 5+ categories are complete>`
