# Agent Run Evidence

- Evidence ID: `OBS-001`
- Run ID: `1c600855dad96ba0a8fd241ff0084401` (schedule run)
- Request ID: `fea74d776e7339c650441676888b8994`
- Group reference: `c4-01`, solo planning request
- Started: `2026-12-22 15:49:31.348 UTC` (planning request opened, immediately after candidate generation)
- Finished: `2026-12-22 15:51:12.719 UTC` (explicit plan save event)
- User-visible planning session duration: `101.376` seconds (`planning_plan_saved.duration_ms`)
- Schedule-run duration: `2.436` seconds (`agent_run_finished.duration_ms`)
- Production URL: `https://ai-travel-planner-811732902604.asia-southeast1.run.app`
- Tested commit/revision: `b761771c4221d7f4d49acfbbc932420208d26bf6` / `ai-travel-planner-00013-p5h`
- Model: `gemini-3.5-flash-lite`
- Schedule run input/output tokens: `1079` / `145`
- Schedule run estimated cost: `$0.0001659` (`cost_usd` in structured event)
- Tool calls: `8`
- Structure-valid tool calls: `8/8` (event-level telemetry reports validity per tool step; full event lines are in the raw study log)
- Repair rounds: `0`
- Validator result: `passed`, `0` violations in `draft_validation`
- Limit stopped: `none`
- Candidate generation is separate: run `096cf54ba0965a352f672b680e7089c0`, duration `6.785` seconds, `8446` input and `523` output tokens, estimated cost `$0.0010538`.
- Raw event source: [`../manual-vs-agent/raw-events.jsonl`](../manual-vs-agent/raw-events.jsonl), entries keyed by `study_request_id="c4-01"` and the run/request IDs above.
- Dashboard resource: `projects/811732902604/dashboards/62178fbd-1d53-43cb-9f89-d95ba1e48b6b`.
- Read-only log/trace links: not recorded; access and console links must be verified for the grader account.

## Redaction check

- [x] No names/emails/account IDs in the selected raw events.
- [x] No credentials/API keys/tokens in the selected raw events.
- [x] No raw personal prompt in the selected raw events.
- [x] Opaque run ID and request ID are sufficient to locate the raw records in the exported evidence.
