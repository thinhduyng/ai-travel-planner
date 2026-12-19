# Dashboard, SLO and Alert Evidence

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
