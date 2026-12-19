# Evidence — Gemini RPM Incident

## Incident

- Post-mortem: [`docs/postmortem/2026-12-13-gemini-rpm-limit.md`](../../../docs/postmortem/2026-12-13-gemini-rpm-limit.md)
- Incident date: `2026-12-13` (Asia/Ho_Chi_Minh)
- Environment: development/evaluation run
- Request affected: `d12`
- Failure: Gemini HTTP `429` caused by the free-tier requests-per-minute limit

## Evidence chain

| Claim | Evidence |
|---|---|
| The first live run hit HTTP 429 on `d12` | [`AI-LOG.md` lines 245–251](../../../AI-LOG.md#2026-12-13-eval-cli-429-retryrepair-refinements-and-committed-12-request-gemini-dev-set-run-pa3) |
| The client lacked bounded retry/backoff before the fix | [`baa9f88` pre-fix implementation](https://github.com/thinhduyng/ai-travel-planner/commit/baa9f8844a831a9aaadfe13a69502e07f6b42fb4) — inspect the parent version of `api/internal/agentrunner/gemini.go` |
| HTTP 429/503 retry and exponential backoff were added | [`baa9f88`](https://github.com/thinhduyng/ai-travel-planner/commit/baa9f8844a831a9aaadfe13a69502e07f6b42fb4), `api/internal/agentrunner/gemini.go` |
| Inter-request delay was added to the evaluation CLI | [`baa9f88`](https://github.com/thinhduyng/ai-travel-planner/commit/baa9f8844a831a9aaadfe13a69502e07f6b42fb4), `api/cmd/agent-eval/main.go` |
| The unchanged dev-set rerun passed | [`runs/dev/report.txt`](../../../runs/dev/report.txt), lines 4–37 |
| Machine-readable rerun result passed | [`runs/dev/report.json`](../../../runs/dev/report.json), lines 4–40 |
| The rerun processed all 12 requests | [`runs/dev/report.txt`](../../../runs/dev/report.txt), line 4 |
| No plan violations occurred in the rerun | [`runs/dev/report.txt`](../../../runs/dev/report.txt), lines 21–22 |
| All 120 tool calls had correct structure | [`runs/dev/report.txt`](../../../runs/dev/report.txt), lines 23–29 |
| The successful rerun was committed after the fix | [`eacca82`](https://github.com/thinhduyng/ai-travel-planner/commit/eacca82c55e8cec3dbf180b00c40af67e387d07) |

## Exact commit metadata

- Fix commit: `baa9f8844a831a9aaadfe13a69502e07f6b42fb4`
- Fix commit time: `2026-12-13 10:42:01 +0700`
- Rerun artifact commit: `eacca82c55e8cec3dbf180b00c40af67e387d07`
- Rerun artifact commit time: `2026-12-13 10:42:15 +0700`

## Verification result

From `runs/dev/report.txt` and `runs/dev/report.json`:

- 12 requests read.
- 12 plans read.
- 0 plans over budget.
- 0 plans with violations.
- 120/120 tool calls with correct structure.
- p90: 6.75 seconds.
- Slowest plan: 7.8 seconds.
- Maximum tool calls: 11.
- Overall result: `PASS`.

## Evidence limitations

The repository does not contain:

- the exact timestamp of the first HTTP 429 response;
- the raw provider response body;
- a production user-impact record;
- a production alert for this development-only run.

These values are not invented in the post-mortem. The incident is supported by the AI log, fix diff, commit timestamps, and successful rerun artifacts.
