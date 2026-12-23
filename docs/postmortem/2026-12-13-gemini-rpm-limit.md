# Incident Post-mortem: Gemini free-tier RPM limit during dev-set evaluation

> Incident date: 2026-12-13 (Asia/Ho_Chi_Minh)
>
> This was a real incident in the development/evaluation run, not a production outage. The first live Gemini dev-set run encountered an HTTP 429 response on request `d12` because the run exceeded the provider's free-tier requests-per-minute limit. The incident record is in [`AI-LOG.md`](../../AI-LOG.md#2026-12-13-eval-cli-429-retryrepair-refinements-and-committed-12-request-gemini-dev-set-run-pa3).

## 1. Summary

The first live run of the 12-request Gemini dev-set evaluation received an HTTP 429 rate-limit response while processing request `d12`. The evaluation could not complete successfully in that run. The team added bounded retry/backoff handling for Gemini HTTP 429/503 responses and an optional delay between evaluation requests, then reran the unchanged published dev set successfully.

## 2. Impact

- **Environment:** Development/evaluation run, not production.
- **Affected operation:** The first 12-request Gemini evaluation run did not complete successfully at request `d12`.
- **Affected users:** No production users; this was a development/evaluation run, not a deployed user request.
- **Number affected:** 0 end users.
- **Duration:** The exact first-failure and recovery timestamps are not recorded in the committed run artifacts. The repository evidence bounds the fix and successful rerun to the commit sequence on 2026-12-13 between approximately 10:13 and 10:42 +07:00.
- **Wrong schedule shown to a group:** No. This was an offline/dev-set evaluation run and did not publish a group schedule.
- **Data loss or exposure:** No evidence of data loss or secret exposure. The retry fix preserved server-side API-key handling and did not add credentials to outputs.

## 3. Timeline

| Time with timezone | Event | Evidence |
|---|---|---|
| 2026-12-13, before 10:42 +07:00 | The first live Gemini dev-set run reached request `d12` and received HTTP 429 from the free-tier RPM limit. The exact request timestamp is not present in the committed artifacts. | `AI-LOG.md` entry “Eval CLI, 429 retry/repair refinements...” states that `d12` hit Gemini free-tier HTTP 429. |
| 2026-12-13 10:42:01 +07:00 | The fix was committed. It added bounded retries for HTTP 429/503 responses and an optional `--delay` between evaluation requests. | Commit [`baa9f88`](https://github.com/thinhduyng/ai-travel-planner/commit/baa9f8844a831a9aaadfe13a69502e07f6b42fb4), `api/internal/agentrunner/gemini.go`, `api/cmd/agent-eval/main.go`. |
| 2026-12-13 10:42:15 +07:00 | The successful 12-request rerun artifacts were committed. | Commit [`eacca82`](https://github.com/thinhduyng/ai-travel-planner/commit/eacca82c55e8cec3dbf180b00c40af67e387d07), `runs/dev/report.txt`, `runs/dev/report.json`, `runs/dev/plans.jsonl`, and `runs/dev/tool-log.jsonl`. |
| 2026-12-13 after the rerun | The rerun passed all 12 requests with zero violations and valid tool structure for all 120 tool calls. | `runs/dev/report.txt:4-37`; `runs/dev/report.json:4-40`. |

## 4. Detection

The issue was detected by the live evaluation run when the Gemini API returned HTTP 429. The first run did not have a provider-rate-limit delay between requests and did not yet have the later bounded retry behavior.

The exact delay from the first 429 response to detection is not recoverable from the committed artifacts. The repository does show that the fix and successful rerun were committed on 2026-12-13 at 10:42:01 and 10:42:15 +07:00.

The incident occurred before production observability was deployed, so no alert existed at the time. Today, the deployed `atp_model_errors_timeouts` log-based metric and `PA5 SLO Alert — Plan Latency > 60s or Model Failure` policy (which monitors `agent_run_finished` for `status="failure"` or `duration_ms > 60000` and has verified firing history on `2026-12-21 17:26:18 UTC`) would catch sustained production model failures/rate limits. Offline CLI evaluation runs still rely on CI exit codes rather than production alerts.

## 5. Root cause

The evaluation sent successive requests to Gemini without enough spacing for the free-tier requests-per-minute quota. When request `d12` was processed, Gemini rejected the request with HTTP 429. The client treated the non-200 response as a failed model request and had no bounded retry/backoff path for this provider rate-limit response.

The contributing mechanism was:

1. The evaluation CLI processed the request list continuously without an inter-request delay.
2. The Gemini client did not retry HTTP 429 or HTTP 503 responses.
3. The free-tier provider quota was lower than the request burst produced by the 12-request run.
4. Therefore, the run stopped at `d12` instead of completing the evaluation.

This was not caused by malformed dev-set data. The subsequent run used the unchanged published evaluator and dev set and passed all requests.

## 6. Fix

- **Fix commit:** [`baa9f88`](https://github.com/thinhduyng/ai-travel-planner/commit/baa9f8844a831a9aaadfe13a69502e07f6b42fb4)
- **Changes:**
  - Added bounded retry handling in `api/internal/agentrunner/gemini.go` for HTTP 429 and HTTP 503.
  - Added exponential backoff between retry attempts.
  - Added the `--delay` option to `api/cmd/agent-eval` so the evaluation can pause between requests, for example `--delay 4s`.
  - Kept the retry bounded by the configured maximum and the request context deadline.
- **Verification:** The rerun artifacts were committed in [`eacca82`](https://github.com/thinhduyng/ai-travel-planner/commit/eacca82c55e8cec3dbf180b00c40af67e387d07).
- **Verification result:** `PASS`; 12/12 plans read, 0 violations, 120/120 tool calls with correct structure, p90 6.75 seconds, slowest plan 7.8 seconds, and maximum 11 tool calls.

The committed report is evidence of the successful rerun, not evidence that the first failed run passed.

## 7. Follow-up

| Action | Owner | Status | Evidence |
|---|---|---|---|
| Add bounded retry/backoff for provider HTTP 429/503 responses. | Backend/agent owner | Done | Commit [`baa9f88`](https://github.com/thinhduyng/ai-travel-planner/commit/baa9f8844a831a9aaadfe13a69502e07f6b42fb4) and `api/internal/agentrunner/gemini.go`. |
| Add an explicit inter-request delay option to the evaluation CLI. | Evaluation/CLI owner | Done | Commit [`baa9f88`](https://github.com/thinhduyng/ai-travel-planner/commit/baa9f8844a831a9aaadfe13a69502e07f6b42fb4) and `api/cmd/agent-eval/main.go`. |
| Keep the published dev set and official evaluator unchanged during recovery. | Evaluation owner | Done | `AI-LOG.md`; successful artifacts in `runs/dev/`. |
| Add production metrics for model errors, rate limits, retries, and timeouts. | Team (Nguyễn Duy Thịnh) | Done | Log-based metric `atp_model_errors_timeouts` on `atp-travel-planner-14245` ([`evidence/pa5/observability/dashboard-slo-alert.md`](../../evidence/pa5/observability/dashboard-slo-alert.md)). |
| Add an alert for sustained model errors/rate limits and verify its history. | Team (Nguyễn Duy Thịnh) | Done | `PA5 SLO Alert — Plan Latency > 60s or Model Failure` fired `2026-12-21 17:26:18 UTC` → `18:02:01 UTC` ([`evidence/pa5/observability/dashboard-slo-alert.md`](../../evidence/pa5/observability/dashboard-slo-alert.md)). |
| Record exact run start/failure/recovery timestamps in structured run logs. | Team | Done (for subsequent runs) | Structured `agent_run_started` / `agent_run_finished` events in `api/internal/telemetry` (verified on `run_id` `bd815b14a665e7274643be823e34230f`). |

## Evidence index

- Evidence chain: [`evidence/pa5/postmortem/incident-evidence.md`](../../evidence/pa5/postmortem/incident-evidence.md).
- Root development record: [`AI-LOG.md`](../../AI-LOG.md), PA3 evaluation entry dated 2026-12-13.
- Fix: commit [`baa9f88`](https://github.com/thinhduyng/ai-travel-planner/commit/baa9f8844a831a9aaadfe13a69502e07f6b42fb4).
- Successful rerun: commit [`eacca82`](https://github.com/thinhduyng/ai-travel-planner/commit/eacca82c55e8cec3dbf180b00c40af67e387d07).
- Successful report: `runs/dev/report.txt` and `runs/dev/report.json`.
- Successful plans and tool log: `runs/dev/plans.jsonl` and `runs/dev/tool-log.jsonl`.

## Limitations of the evidence

The repository records the incident, the fix, and the successful rerun, but it does not preserve the exact timestamp of the first HTTP 429 response, the raw provider response, or a production alert for this development run. Those facts are intentionally not invented here.
