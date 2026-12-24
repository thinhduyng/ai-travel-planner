# Product Evidence — Agent to Saved Plan

- Evidence ID: `PROD-004`
- Verification status: `PARTIALLY VERIFIED BY THE CRITERION 4 STUDY ON A PRIOR DEPLOYMENT`
- Production URL: `https://ai-travel-planner-811732902604.asia-southeast1.run.app`
- Commit/revision: `b761771c4221d7f4d49acfbbc932420208d26bf6` / `ai-travel-planner-00013-p5h`
- Account role: `member tester; account identifier withheld`
- Group reference: `c4-01 solo request`
- Candidate run ID: `096cf54ba0965a352f672b680e7089c0`
- Schedule run ID: `1c600855dad96ba0a8fd241ff0084401`
- Request ID: `fea74d776e7339c650441676888b8994`
- Planning request opened: `2026-12-22 15:49:31.348 UTC`
- Plan saved: `2026-12-22 15:51:12.719 UTC`
- Tester: `Nguyen Duy Thinh (team member)`

## Evidence links

- Raw correlated events: [`../manual-vs-agent/raw-events.jsonl`](../manual-vs-agent/raw-events.jsonl), filtered by `study_request_id="c4-01"` and the IDs above.
- Full study method and results: [`../../docs/manual-vs-agent.md`](../../docs/manual-vs-agent.md).
- Correlated production log evidence: [`../manual-vs-agent/raw-events.jsonl`](../manual-vs-agent/raw-events.jsonl), keyed by the run IDs above.
- Dashboard resource: `projects/811732902604/dashboards/62178fbd-1d53-43cb-9f89-d95ba1e48b6b`.
- Trace/log console URL: `Not recorded`; use the run ID with read-only Cloud Logging access prepared for marking.

This evidence records one successful agent planning and save session on revision `ai-travel-planner-00013-p5h`. It does not verify the final release deployment or behavior outside the logged events.
