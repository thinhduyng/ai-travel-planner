# Dashboard, SLO and Alert Evidence

- **Evidence ID:** `OBS-002`
- **GCP Project:** `atp-travel-planner-14245` (project number `811732902604`)
- **Read-only grader access:** Granted directly to **`nhkhanh@fit.hcmus.edu.vn`** (`roles/logging.viewer`, `roles/monitoring.viewer`, `roles/browser`), verified on `2026-12-23T15:25:26Z`.
- **Dashboard URL:** <https://console.cloud.google.com/monitoring/dashboards/builder/62178fbd-1d53-43cb-9f89-d95ba1e48b6b?project=atp-travel-planner-14245>
- **Logs Explorer URL:** <https://console.cloud.google.com/logs/query?project=atp-travel-planner-14245>
- **Alerting URL:** <https://console.cloud.google.com/monitoring/alerting?project=atp-travel-planner-14245>
- **Verified at:** `2026-12-23T15:15:32Z` (`2026-12-23 22:15:32 +07:00`)

## 2026-12-23 Cloud Monitoring & Cloud Logging verification

- **Dashboard:** `AI Travel Planner — PA5 Production Observability`, resource `projects/811732902604/dashboards/62178fbd-1d53-43cb-9f89-d95ba1e48b6b`.
- **Log-based metrics configured:** `atp_plans_completed`, `atp_plan_duration_ms`, `atp_tool_calls_valid`, `atp_tool_calls_total`, `atp_repair_rounds`, `atp_validator_violations_blocked`, `atp_limit_12_calls_hit`, `atp_limit_90s_hit`, `atp_model_errors_timeouts`, and `atp_model_spend_usd`.
- **Single-`run_id` trace verified:** Filtering Cloud Logging by `jsonPayload.run_id="bd815b14a665e7274643be823e34230f"` (`2026-12-22T23:47:37Z` → `23:48:46Z`) returns the complete trace: `agent_run_started` → 10 individual `agent_tool_call` entries with tool names and `duration_ms` → `agent_model_call` (`gemini-3.5-flash-lite`, `prompt_tokens=4077`) → `agent_repair` (`repair_rounds=2`) → `agent_run_finished` (`duration_ms=9999`, `output_tokens=1889`, `cost_usd=0.001163`) → `draft_validation` (`passed`, `1072ms`) → `draft_saved` (`1552ms`) → `planning_plan_saved` (`103938ms`).

## Required metrics (measured from production Cloud Logging)

Window: `2026-12-22T15:49:30Z` → `2026-12-22T23:47:47Z` (`20` `agent_run_finished` events = `10` complete agent plans; `20` `draft_validation` events).

| Metric | Log-based metric / panel | Observed value | Time range | Evidence |
|---|---|---:|---|---|
| Plans completed | `atp_plans_completed` | `10` schedule plans (`20` agent ops) | 2026-12-22 15:49–23:47 UTC | Cloud Logging `agent_run_finished` |
| Plan duration p50 | `atp_plan_duration_ms` | `5.53 s` (`5,533 ms`, schedule) / `6.24 s` (all ops) | 2026-12-22 15:49–23:47 UTC | Cloud Logging `agent_run_finished` |
| Plan duration p90 | `atp_plan_duration_ms` | `12.13 s` (`12,125 ms`, schedule) / `13.50 s` (all ops) | 2026-12-22 15:49–23:47 UTC | Cloud Logging `agent_run_finished` |
| Correct tool structure share | `atp_tool_calls_valid` / `atp_tool_calls_total` | `100.0%` (`113 / 113`) | 2026-12-22 15:49–23:47 UTC | Cloud Logging `agent_run_finished` |
| Repair rounds | `atp_repair_rounds` | `13` total (`6` runs hit `repair_rounds` limit) | 2026-12-22 15:49–23:47 UTC | Cloud Logging `agent_run_finished` |
| Validator-blocked violations | `atp_validator_violations_blocked` | `0` blocked on Save (`20 / 20` passed) | 2026-12-22 15:49–23:47 UTC | Cloud Logging `draft_validation` |
| 12-call stops | `atp_limit_12_calls_hit` | `0` | 2026-12-22 15:49–23:47 UTC | Cloud Logging `agent_run_finished` |
| 90-second stops | `atp_limit_90s_hit` | `0` | 2026-12-22 15:49–23:47 UTC | Cloud Logging `agent_run_finished` |
| Model errors / timeouts | `atp_model_errors_timeouts` | `0` | 2026-12-22 15:49–23:47 UTC | Cloud Logging `agent_run_finished` |
| Model spend vs. cap | `atp_model_spend_usd` | `$0.016340` total (`$0.001634` / plan) vs. `$5.00` cap (`0.33%`) | 2026-12-22 15:49–23:47 UTC | Cloud Logging `cost_usd` (`110,615` in / `13,196` out tokens) |

## SLO & Alert History

- **SLO statement:** `90% of agent schedule runs return within 60 seconds`
- **Current result:** `100%` within 60 seconds (`p90 = 12.13 s`, `max = 14.96 s` across 10 production schedule runs)
- **Alert policies enabled:**
  1. `PA5 SLO Alert — Plan Latency > 60s or Model Failure` — fires on `agent_run_finished` where `duration_ms > 60000` or `status="failure"`.
  2. `PA5 SLO Latency Alert — Plan p50/p90 > 60s` — fires when `atp_plan_duration_ms > 60000 ms`.
- **Alert fired:** `Yes` (policy #1)
- **Fired episode:** Opened `2026-12-21 17:26:18 UTC` → closed `2026-12-21 18:02:01 UTC` on revision `ai-travel-planner-00011-k7h`.

## Redaction check

- [x] No credentials, API keys, or secrets in dashboard panels or logs.
- [x] URLs contain only project ID and dashboard resource ID, no secrets.
- [x] Logs contain only opaque `run_id`, event names, counts, durations, and model token/cost aggregates — no names, emails, or raw prompts.
