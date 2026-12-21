# Manual Mode vs Agent Mode — PA#5

> Đây là file evidence chính cho criterion 4. Chỉ thay các placeholder `<FILL_...>` bằng dữ liệu từ deployment thật. Không dùng stopwatch làm timing chính; thời gian phải lấy từ system events/logs/metrics.

## 1. Test metadata

- Production URL: `<FILL_PRODUCTION_URL>`
- Tested commit SHA: `<FILL_COMMIT_SHA>`
- Cloud Run revision: `<FILL_CLOUD_RUN_REVISION>`
- Test period: `<FILL_START_DATETIME_TIMEZONE>` → `<FILL_END_DATETIME_TIMEZONE>`
- Person/people running the tests: `<FILL_PERSON_OR_ROLE>`
- Had the tester seen the requests before: `<FILL_YES_NO_AND_EXPLANATION>`
- Timing source: `<FILL_LOG_QUERY_OR_METRIC_URL>`
- Timing definition: from `request_opened` to `plan_saved`
- Evidence directory: [`evidence/pa5/manual-vs-agent/`](../evidence/pa5/manual-vs-agent/)

## 2. Method

### Agent mode

`<FILL_DESCRIBE_AGENT_FLOW_USED_ON_DEPLOYMENT>`

Expected flow:

1. Open the request.
2. Select AI mode.
3. Start candidate generation.
4. Confirm candidates.
5. Generate the schedule.
6. Make any required user edits.
7. Review the validation result.
8. Explicitly Save the schedule.

### Manual mode

`<FILL_DESCRIBE_MANUAL_FLOW_USED_ON_DEPLOYMENT>`

Expected flow:

1. Open the same request.
2. Select Manual mode.
3. Select places manually.
4. Build/review the schedule through the manual flow.
5. Make any required user edits.
6. Review the same backend validation result.
7. Explicitly Save the schedule.

### Ordering

Alternate which mode runs first so the second mode does not always benefit from the first:

- Request 1: Agent first.
- Request 2: Manual first.
- Request 3: Agent first.
- Request 4: Manual first.
- Request 5: Agent first.
- Request 6: Manual first.
- Request 7: Agent first.
- Request 8: Manual first.
- Request 9: Agent first.
- Request 10: Manual first.

## 3. Summary result

- Completed requests: `<FILL_NUMBER>` / 10
- Agent runs saved successfully: `<FILL_NUMBER>` / 10
- Manual runs saved successfully: `<FILL_NUMBER>` / 10
- Median `agent time / manual time`: `<FILL_MEDIAN_RATIO>`
- Target: `median <= 0.5`
- Target met: `<FILL_YES_OR_NO>`
- Agent-lost request: `<FILL_REQUEST_ID>`
- Why the agent lost on that request: `<FILL_EVIDENCE_BASED_EXPLANATION>`

A failed target must be reported honestly. A miss still receives credit when the method and evidence are complete.

## 4. Results table

| # | Request ID | Source | Dates/hours | Starting point | Budget | Group | Tester had seen it? | First mode | Agent time (s) | Manual time (s) | Ratio | Agent violations | Manual violations | Agent edits before Save | Agent run ID | Manual run ID | Agent result | Manual result |
|---:|---|---|---|---|---|---|---|---|---:|---:|---:|---|---|---:|---|---|---|---|
| 1 | `<FILL_REQ_01>` | `<FILL_DEV_SET_OR_TEAM_AUTHORED>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | Agent | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |
| 2 | `<FILL_REQ_02>` | `<FILL_DEV_SET_OR_TEAM_AUTHORED>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | Manual | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |
| 3 | `<FILL_REQ_03>` | `<FILL_DEV_SET_OR_TEAM_AUTHORED>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | Agent | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |
| 4 | `<FILL_REQ_04>` | `<FILL_DEV_SET_OR_TEAM_AUTHORED>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | Manual | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |
| 5 | `<FILL_REQ_05>` | `<FILL_DEV_SET_OR_TEAM_AUTHORED>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | Agent | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |
| 6 | `<FILL_REQ_06>` | `<FILL_DEV_SET_OR_TEAM_AUTHORED>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | Manual | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |
| 7 | `<FILL_REQ_07>` | `<FILL_DEV_SET_OR_TEAM_AUTHORED>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | Agent | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |
| 8 | `<FILL_REQ_08>` | `<FILL_DEV_SET_OR_TEAM_AUTHORED>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | Manual | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |
| 9 | `<FILL_REQ_09>` | `<FILL_DEV_SET_OR_TEAM_AUTHORED>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | Agent | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |
| 10 | `<FILL_REQ_10>` | `<FILL_DEV_SET_OR_TEAM_AUTHORED>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | Manual | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` | `<FILL>` |

## 5. Timing calculation

For each run:

```text
run_time_seconds = plan_saved_timestamp - request_opened_timestamp
```

For each request:

```text
ratio = agent_time_seconds / manual_time_seconds
```

Fill the calculation table:

| Request ID | Agent time (s) | Manual time (s) | Ratio |
|---|---:|---:|---:|
| `<FILL_REQ_01>` | `<FILL>` | `<FILL>` | `<FILL>` |
| `<FILL_REQ_02>` | `<FILL>` | `<FILL>` | `<FILL>` |
| `<FILL_REQ_03>` | `<FILL>` | `<FILL>` | `<FILL>` |
| `<FILL_REQ_04>` | `<FILL>` | `<FILL>` | `<FILL>` |
| `<FILL_REQ_05>` | `<FILL>` | `<FILL>` | `<FILL>` |
| `<FILL_REQ_06>` | `<FILL>` | `<FILL>` | `<FILL>` |
| `<FILL_REQ_07>` | `<FILL>` | `<FILL>` | `<FILL>` |
| `<FILL_REQ_08>` | `<FILL>` | `<FILL>` | `<FILL>` |
| `<FILL_REQ_09>` | `<FILL>` | `<FILL>` | `<FILL>` |
| `<FILL_REQ_10>` | `<FILL>` | `<FILL>` | `<FILL>` |

Median calculation:

```text
Sorted ratios: <FILL_SORTED_RATIOS>
Median: <FILL_MEDIAN_CALCULATION>
Final median: <FILL_MEDIAN_RATIO>
```

## 6. Raw event evidence

Use the actual structured event lines from the system. Do not replace them with stopwatch notes.

### `<FILL_REQ_01>` — Agent

- Run ID: `<FILL_AGENT_RUN_ID>`
- Open event: `<FILL_REQUEST_OPENED_EVENT>`
- Save event: `<FILL_PLAN_SAVED_EVENT>`
- Duration: `<FILL_SECONDS>` seconds
- Log/metric query: `<FILL_READ_ONLY_URL_OR_FILE>`

```text
<FILL_RAW_AGENT_EVENT_LINE_1>
<FILL_RAW_AGENT_EVENT_LINE_2>
```

### `<FILL_REQ_01>` — Manual

- Run ID: `<FILL_MANUAL_RUN_ID>`
- Open event: `<FILL_REQUEST_OPENED_EVENT>`
- Save event: `<FILL_PLAN_SAVED_EVENT>`
- Duration: `<FILL_SECONDS>` seconds
- Log/metric query: `<FILL_READ_ONLY_URL_OR_FILE>`

```text
<FILL_RAW_MANUAL_EVENT_LINE_1>
<FILL_RAW_MANUAL_EVENT_LINE_2>
```

> Repeat this subsection for all 10 requests. Redact names, emails, account IDs, credentials and tokens while preserving timestamp, event type and run ID.

## 7. Request details

### `<FILL_REQ_01>`

- Source: `<FILL_DEV_SET_OR_TEAM_AUTHORED>`
- Dates: `<FILL>`
- Daily hours: `<FILL>`
- Starting point: `<FILL>`
- Budget: `<FILL>`
- Group: `<FILL_REDACTED_GROUP_REFERENCE>`
- Tester: `<FILL_ROLE_OR_INITIALS>`
- Seen before: `<FILL_YES_NO>`
- Mode first: Agent
- Agent violations blocked: `<FILL>`
- Manual violations blocked: `<FILL>`
- Agent edits before Save: `<FILL>`
- Explanation/notes: `<FILL>`

> Repeat this subsection for all 10 requests.

## 8. Where the agent lost

- Request ID: `<FILL_REQUEST_ID>`
- Agent time: `<FILL_SECONDS>` seconds
- Manual time: `<FILL_SECONDS>` seconds
- Agent edits: `<FILL_COUNT>`
- Evidence: `<FILL_RUN_IDS_AND_LOG_LINKS>`
- Explanation: `<FILL_TECHNICAL_OR_USER_FLOW_REASON>`

## 9. Reproduction for grader

- Request ID to repeat: `<FILL_REQUEST_ID>`
- Production URL: `<FILL_PRODUCTION_URL>`
- Commit/revision: `<FILL_SHA_REVISION>`
- Account role: `<FILL_ROLE>`
- Required input: `<FILL_DATES_HOURS_START_BUDGET_GROUP>`
- Agent run lookup: `<FILL_LOG_QUERY_INSTRUCTION>`
- Manual run lookup: `<FILL_LOG_QUERY_INSTRUCTION>`

## 10. Evidence checklist

- [ ] All 10 requests are listed.
- [ ] Both modes were run for every request.
- [ ] Mode order alternated.
- [ ] Times came from system events/logs/metrics.
- [ ] Raw event lines are included.
- [ ] Violations are recorded for both modes.
- [ ] Agent edit count is recorded for every request.
- [ ] Median ratio is calculated.
- [ ] Target result is stated honestly.
- [ ] At least one agent-lost request is explained.
- [ ] Grader can find the repeated request's two runs.
- [ ] No secret or personal data is included.
