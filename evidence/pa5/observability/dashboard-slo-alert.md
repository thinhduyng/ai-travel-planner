# Dashboard, SLO and Alert Evidence

## 2026-12-23 Cloud Monitoring verification

- Dashboard exists: `AI Travel Planner — PA5 Production Observability`, resource `projects/811732902604/dashboards/62178fbd-1d53-43cb-9f89-d95ba1e48b6b`.
- The dashboard defines panels for plans per hour, plan duration p50/p90, valid versus total tool calls, repair rounds, validator-blocked violations, 12-call and 90-second limits, model errors/timeouts, and model spend versus a `$5.00` threshold.
- Log-based metrics exist for all dashboard panels. The metric names are `atp_plans_completed`, `atp_plan_duration_ms`, `atp_tool_calls_valid`, `atp_tool_calls_total`, `atp_repair_rounds`, `atp_validator_violations_blocked`, `atp_limit_12_calls_hit`, `atp_limit_90s_hit`, `atp_model_errors_timeouts`, and `atp_model_spend_usd`.
- Two enabled alert policies exist. `PA5 SLO Alert — Plan Latency > 60s or Model Failure` checks `agent_run_finished` events for `duration_ms > 60000` or `status="failure"`. `PA5 SLO Latency Alert — Plan p50/p90 > 60s` checks the `atp_plan_duration_ms` metric above `60000 ms`.
- Alert history confirms one closed alert episode for the first policy. It opened at `2026-12-21 17:26:18 UTC` and closed at `2026-12-21 18:02:01 UTC` on revision `ai-travel-planner-00011-k7h`.
- The alert metadata did not include a matching `run_id`, and this command verification did not retrieve a percentage SLO result. The dashboard and policies are configured, while read-only access and screenshot redaction still require human verification.

- Evidence ID: `OBS-002`
- Dashboard URL: `<FILL_READ_ONLY_URL>`
- SLO URL/query: `<FILL_READ_ONLY_URL_OR_QUERY>`
- Alert URL/history: `<FILL_READ_ONLY_URL>`
- Checked at: `<FILL_DATETIME_TIMEZONE>`
- Checked by role: `<FILL_ROLE>`

## Required metrics

| Metric | Query/panel | Observed value | Time range | Evidence |
|---|---|---:|---|---|
| Plans per hour | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |
| Plan duration p50 | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |
| Plan duration p90 | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |
| Correct tool structure share | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |
| Repair rounds | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |
| Validator-blocked violations | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |
| 12-call stops | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |
| 90-second stops | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |
| Model errors/timeouts | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |
| Model spend vs cap | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |

## SLO

- SLO statement: `<FILL例如 90% of plans returned within 60 seconds>`
- Window: `<FILL>`
- Current result: `<FILL>`
- Alert condition: `<FILL>`
- Alert fired: `<FILL_YES_NO>`
- Fired at: `<FILL_DATETIME_TIMEZONE_OR_NOT_FIRED>`
- Matching log/run ID: `<FILL_RUN_ID_OR_NONE>`

## Redaction check

- [ ] Dashboard screenshot contains no credentials.
- [ ] URLs do not contain secrets.
- [ ] Logs shown in the dashboard contain no personal data.
