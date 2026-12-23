# Manual Mode vs Agent Mode — PA#5

## 1. Test metadata

- Production URL: `https://ai-travel-planner-811732902604.asia-southeast1.run.app`
- Tested commit SHA: `b761771c4221d7f4d49acfbbc932420208d26bf6` (PR #32)
- Cloud Run revision: `ai-travel-planner-00013-p5h` (project `atp-travel-planner-14245`, region `asia-southeast1`)
- Test period: `2026-12-22T15:49:31.347987465Z` → `2026-12-22T23:48:46.948371242Z` (`2026-12-22 22:49:31 UTC+07:00 (UTC+07:00)` → `2026-12-23 06:48:46 UTC+07:00 (UTC+07:00)`)
- Person running the tests: Nguyen Duy Thinh (team member)
- Had the tester seen the requests before: No (the 10 requests in `evidence/pa5/manual-vs-agent/requests.json` were authored by another teammate, Le Anh Duy, and run blind on first pass by Nguyen Duy Thinh)
- Timing source: GCP Cloud Logging structured JSON events emitted by `POST /v1/telemetry/planning-session` (`planning_request_opened` and `planning_plan_saved`) on `resource.labels.service_name="ai-travel-planner"`
- Timing definition: wall-clock `duration_ms` recorded by `web/src/planningSession.ts` from `planning_request_opened` (when the draft opens) to `planning_plan_saved` (when explicit Save completes), cross-checked against Cloud Logging server timestamps
- Evidence files: [`evidence/pa5/manual-vs-agent/requests.json`](../evidence/pa5/manual-vs-agent/requests.json) and [`evidence/pa5/manual-vs-agent/raw-events.jsonl`](../evidence/pa5/manual-vs-agent/raw-events.jsonl)

## 2. Method

### Agent mode

Executed on the live Cloud Run deployment (`https://ai-travel-planner-811732902604.asia-southeast1.run.app`) with a dedicated group configured beforehand for each request's budget, member caps, and profile interests:

1. Open **New plan** on the request's group, enter the exact dates, daily hours, and starting place, and select **Get suggested places** (AI mode).
2. When the candidate draft opens, the frontend logs `planning_request_opened` with `mode="agent"`, `request_id=<draftId>`, `session_id`, and the candidate `run_id`.
3. Review candidates (pin/remove if needed) and click **Confirm & schedule** (Confirmation 1/2).
4. Wait for the backend agent schedule generation and automated repair rounds (up to 2 rounds) to complete.
5. Make any needed user edits to satisfy the request or clear validation/repair alerts (`edits_before_save` and `violations_blocked` are tracked automatically).
6. Review the backend validation result (0 violations) and click **Save plan & share with group** (Confirmation 2/2), logging `planning_plan_saved` with the schedule `run_id` and `duration_ms`.

> **Instrumentation note:** `planning_request_opened` fires immediately after initial candidate generation returns and the draft screen mounts (`web/src/screens/TripSetupScreen.tsx`). Candidate generation duration is logged separately on the candidate `run_id` (`agent_run_finished`, `operation="candidates"`, 1.9–13.9 s across these 10 runs). Both modes are measured by the same system event boundary (`planning_request_opened` → `planning_plan_saved`) that grader reruns produce.

### Manual mode

Executed on the same group and deployment:

1. Open **New plan** on the same group, enter the identical dates, daily hours, and starting place, and select **Pick places manually** (Manual mode).
2. Select catalog places and submit to open the draft, logging `planning_request_opened` with `mode="manual"`, `request_id=<draftId>`, `session_id`, and the manual draft `run_id`.
3. Build and arrange stops, times, and menu items manually using the same place catalog and backend validator.
4. Fix any validator violations (e.g., opening-hours or overlap errors) until 0 violations remain.
5. Click **Save plan & share with group**, logging `planning_plan_saved` with the same `run_id` and `duration_ms`.

### Ordering

The first mode strictly alternated across all 10 requests and was verified against Cloud Logging UTC timestamps:

- `c4-01`: Agent first → Manual second.
- `c4-02`: Manual first → Agent second.
- `c4-03`: Agent first → Manual second.
- `c4-04`: Manual first → Agent second.
- `c4-05`: Agent first → Manual second.
- `c4-06`: Manual first → Agent second.
- `c4-07`: Agent first → Manual second.
- `c4-08`: Manual first → Agent second.
- `c4-09`: Agent first → Manual second.
- `c4-10`: Manual first → Agent second.

## 3. Summary result

- Completed requests: **10 / 10**
- Agent runs saved successfully: **10 / 10**
- Manual runs saved successfully: **10 / 10**
- Median `agent time / manual time`: **`0.6217`** (approx. `0.62x`)
- Target: `median <= 0.5`
- Target met: **No** (`0.6217 > 0.50`; 4 of 10 requests met `<= 0.5`: `c4-02`, `c4-04`, `c4-06`, `c4-10`)
- Agent-lost requests: **`c4-05`** (`2.03x` slower), **`c4-09`** (`1.56x` slower), and **`c4-01`** (`1.03x` slower)
- Why the agent lost on `c4-05` and `c4-09`: In both runs (and 6 of 10 agent runs overall), the backend scheduler exhausted its 2 automatic repair rounds (`limit_hit="repair_rounds"`) and returned an under-filled or incomplete schedule (missing a pinned stop on `c4-09`), forcing the user to wait through repair retries, inspect the repair alert, and manually add stops before saving.

## 4. Results table

| # | Request ID | Source | Dates / Hours | Starting point | Budget | Group | Seen before? | First mode | Agent time (s) | Manual time (s) | Ratio | Agent violations (UI / repairs) | Manual violations | Agent edits before Save | Agent `run_id` (schedule) | Manual `run_id` | Agent result | Manual result |
|---:|---|---|---|---|---|---|---|---|---:|---:|---:|---|---:|---:|---|---|---|---|
| 1 | `c4-01` | Team-authored (`planned-own`) | 2026-12-29 (08:00-18:00) | `p014` (Bưu điện Trung tâm Sài Gòn) | 300,000 VND (solo) | Solo (1 member) | No | Agent | 101.38 | 98.89 | 1.0251 | 0 blocked / 0 repair(s) | 0 | 0 | `1c600855dad96ba0a8fd241ff0084401` | `f436173c33133c243e49e44bc876db10` | Saved (0 violations) | Saved (0 violations) |
| 2 | `c4-02` | Team-authored (`planned-own`) | 2026-12-23 (09:00-21:00) | `p079` (Chợ Bến Thành) | 150,000 VND (solo) | Solo (1 member) | No | Manual | 39.44 | 191.18 | 0.2063 | 0 blocked / 0 repair(s) | 0 | 0 | `bb80cf46be16535b80fc53d035cf4752` | `c6c95350018e4dca7f2ee2523b26155d` | Saved (0 violations) | Saved (0 violations) |
| 3 | `c4-03` | Team-authored (`planned-own`) | 2026-12-24 (09:00-20:00) | `p017` (Phố đi bộ Nguyễn Huệ) | 900,000 VND total (m1 <= 200,000; m2 <= 400,000; m3 no cap) | Group (3 members) | No | Agent | 121.53 | 183.51 | 0.6623 | 0 blocked / 2 repair(s) (`repair_rounds`) | 3 | 2 | `7ab4b9069cbd45b7857d0720d15c9196` | `f7b57c06b1b6754db570df2eb40c6a5b` | Saved (0 violations) | Saved (0 violations) |
| 4 | `c4-04` | Team-authored (`planned-own`) | 2026-12-25, 2026-12-26 (08:30-21:00) | `p013` (Dinh Độc Lập) | 1,600,000 VND total (m1 no cap; m2 no cap; m3 no cap; m4 no cap) | Group (4 members) | No | Manual | 27.10 | 151.56 | 0.1788 | 0 blocked / 1 repair(s) | 0 | 0 | `b51f94a3f47e232c17371c3f3ea718f4` | `13e71c37b65f4ba35ec620d305bc079f` | Saved (0 violations) | Saved (0 violations) |
| 5 | `c4-05` | Team-authored (`planned-own`) | 2026-12-27 (17:00-23:30) | `p017` (Phố đi bộ Nguyễn Huệ) | 600,000 VND (solo) | Solo (1 member) | No | Agent | 193.63 | 95.43 | 2.0291 | 0 blocked / 2 repair(s) (`repair_rounds`) | 0 | 1 | `1c9025375b245665d2fd3ecd2d71107d` | `555e40f1240d582bf1656e0a4ff18f69` | Saved (0 violations) | Saved (0 violations) |
| 6 | `c4-06` | Team-authored (`planned-own`) | 2026-12-28 (07:00-12:00) | `p020` (Hồ Con Rùa (Công trường Quốc tế)) | 500,000 VND total (m1 <= 250,000; m2 <= 250,000) | Group (2 members) | No | Manual | 96.72 | 201.74 | 0.4794 | 0 blocked / 2 repair(s) (`repair_rounds`) | 1 | 1 | `c9fa50f73e8890d7ef22824872db362f` | `1adb80d1b3fc9cef0cb3413df811e9ad` | Saved (0 violations) | Saved (0 violations) |
| 7 | `c4-07` | Team-authored (`planned-own`) | 2026-12-30 (09:00-17:00) | `p016` (Nhà hát Thành phố Hồ Chí Minh) | 500,000 VND (solo) | Solo (1 member) | No | Agent | 96.44 | 96.92 | 0.9951 | 0 blocked / 2 repair(s) (`repair_rounds`) | 0 | 2 | `5787bee883e286d711a3f22f5627deba` | `b8712d5ac6bd6d3e135a8eac6c35ca83` | Saved (0 violations) | Saved (0 violations) |
| 8 | `c4-08` | Team-authored (`planned-own`) | 2026-12-23 (10:00-19:00) | `p079` (Chợ Bến Thành) | 1,000,000 VND total (m1 <= 100,000; m2 <= 150,000; m3 no cap; m4 no cap; m5 no cap) | Group (5 members) | No | Manual | 103.94 | 178.88 | 0.5811 | 0 blocked / 2 repair(s) (`repair_rounds`) | 0 | 1 | `bd815b14a665e7274643be823e34230f` | `362ad005a88381e40873cda47beaba5c` | Saved (0 violations) | Saved (0 violations) |
| 9 | `c4-09` | Team-authored (`planned-own`) | 2026-12-24 (13:00-22:00) | `p099` (Phố ẩm thực Vĩnh Khánh) | 350,000 VND (solo) | Solo (1 member) | No | Agent | 209.41 | 134.19 | 1.5605 | 0 blocked / 2 repair(s) (`repair_rounds`) | 0 | 2 | `6cad213c862a2d5ffd0d522ccc0c7c0a` | `480b74d38620dae6cc2e50afb510cf7e` | Saved (0 violations) | Saved (0 violations) |
| 10 | `c4-10` | Team-authored (`planned-own`) | 2026-12-25, 2026-12-26 (08:00-17:00) | `p004` (Bảo tàng Thành phố Hồ Chí Minh) | 700,000 VND (solo) | Solo (1 member) | No | Manual | 33.39 | 157.70 | 0.2117 | 0 blocked / 0 repair(s) | 1 | 0 | `ae6779c1fbeb9ada41a70c0fd3fcd32e` | `57adc338c1283362c45817626ab32b21` | Saved (0 violations) | Saved (0 violations) |

## 5. Timing calculation

For each run:

```text
run_time_seconds = duration_ms / 1000  (cross-checked with plan_saved_timestamp - request_opened_timestamp)
ratio = agent_time_seconds / manual_time_seconds
```

| Request ID | Agent time (s) | Manual time (s) | Ratio (`agent / manual`) | Met `<= 0.5`? |
|---|---:|---:|---:|---|
| `c4-01` | 101.38 | 98.89 | 1.0251 | No |
| `c4-02` | 39.44 | 191.18 | 0.2063 | Yes |
| `c4-03` | 121.53 | 183.51 | 0.6623 | No |
| `c4-04` | 27.10 | 151.56 | 0.1788 | Yes |
| `c4-05` | 193.63 | 95.43 | 2.0291 | No |
| `c4-06` | 96.72 | 201.74 | 0.4794 | Yes |
| `c4-07` | 96.44 | 96.92 | 0.9951 | No |
| `c4-08` | 103.94 | 178.88 | 0.5811 | No |
| `c4-09` | 209.41 | 134.19 | 1.5605 | No |
| `c4-10` | 33.39 | 157.70 | 0.2117 | Yes |

Median calculation:

```text
Sorted ratios: 0.1788, 0.2063, 0.2117, 0.4794, 0.5811, 0.6623, 0.9951, 1.0251, 1.5605, 2.0291
Median (average of 5th and 6th): (0.5811 + 0.6623) / 2 = 0.6217
Target <= 0.5 met: No (0.6217 > 0.5000)
```

## 6. Raw event evidence

All lines below were exported directly from GCP Cloud Logging (`atp-travel-planner-14245`, revision `ai-travel-planner-00013-p5h`). Full correlated event records (including `agent_run_finished` and `draft_validation`) are also stored in [`evidence/pa5/manual-vs-agent/raw-events.jsonl`](../evidence/pa5/manual-vs-agent/raw-events.jsonl). No names, emails, account IDs, credentials, or prompts appear in any log line.

### `c4-01` — Agent

- Draft / Request ID: `fea74d776e7339c650441676888b8994`
- Session ID: `sess-53d9c529cb794ae3`
- Candidate Run ID: `096cf54ba0965a352f672b680e7089c0` · Schedule Run ID: `1c600855dad96ba0a8fd241ff0084401`
- Duration: `101.38` seconds (`duration_ms=101376`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="fea74d776e7339c650441676888b8994"`

```json
{"timestamp": "2026-12-22T15:49:31.347987465Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "agent", "msg": "planning_request_opened", "request_id": "fea74d776e7339c650441676888b8994", "run_id": "096cf54ba0965a352f672b680e7089c0", "service": "ai-travel-planner", "session_id": "sess-53d9c529cb794ae3", "violations_blocked": 0}
{"timestamp": "2026-12-22T15:51:12.719457600Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 101376, "edits_before_save": 0, "event": "planning_plan_saved", "level": "INFO", "mode": "agent", "msg": "planning_plan_saved", "request_id": "fea74d776e7339c650441676888b8994", "run_id": "1c600855dad96ba0a8fd241ff0084401", "service": "ai-travel-planner", "session_id": "sess-53d9c529cb794ae3", "violations_blocked": 0}
```

### `c4-01` — Manual

- Draft / Request ID: `adf80571c8251252ad09a6021b079644`
- Session ID: `sess-ee4d1dfde4b11de1`
- Run ID: `f436173c33133c243e49e44bc876db10`
- Duration: `98.89` seconds (`duration_ms=98891`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="adf80571c8251252ad09a6021b079644"`

```json
{"timestamp": "2026-12-22T15:53:57.513141337Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "manual", "msg": "planning_request_opened", "request_id": "adf80571c8251252ad09a6021b079644", "run_id": "f436173c33133c243e49e44bc876db10", "service": "ai-travel-planner", "session_id": "sess-ee4d1dfde4b11de1", "violations_blocked": 0}
{"timestamp": "2026-12-22T15:55:36.397884216Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 98891, "edits_before_save": 4, "event": "planning_plan_saved", "level": "INFO", "mode": "manual", "msg": "planning_plan_saved", "request_id": "adf80571c8251252ad09a6021b079644", "run_id": "f436173c33133c243e49e44bc876db10", "service": "ai-travel-planner", "session_id": "sess-ee4d1dfde4b11de1", "violations_blocked": 0}
```

### `c4-02` — Agent

- Draft / Request ID: `b44daa2856b6002ece7d19673a39c5cc`
- Session ID: `sess-1ad3b6c07c6931b0`
- Candidate Run ID: `a2449f759e8e128655500dfdf8ca0ff7` · Schedule Run ID: `bb80cf46be16535b80fc53d035cf4752`
- Duration: `39.44` seconds (`duration_ms=39439`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="b44daa2856b6002ece7d19673a39c5cc"`

```json
{"timestamp": "2026-12-22T16:05:02.515573255Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "agent", "msg": "planning_request_opened", "request_id": "b44daa2856b6002ece7d19673a39c5cc", "run_id": "a2449f759e8e128655500dfdf8ca0ff7", "service": "ai-travel-planner", "session_id": "sess-1ad3b6c07c6931b0", "violations_blocked": 0}
{"timestamp": "2026-12-22T16:05:41.952854418Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 39439, "edits_before_save": 0, "event": "planning_plan_saved", "level": "INFO", "mode": "agent", "msg": "planning_plan_saved", "request_id": "b44daa2856b6002ece7d19673a39c5cc", "run_id": "bb80cf46be16535b80fc53d035cf4752", "service": "ai-travel-planner", "session_id": "sess-1ad3b6c07c6931b0", "violations_blocked": 0}
```

### `c4-02` — Manual

- Draft / Request ID: `d8d39c8c33cce65e685f9c0b65356f58`
- Session ID: `sess-3769e5186d265d28`
- Run ID: `c6c95350018e4dca7f2ee2523b26155d`
- Duration: `191.18` seconds (`duration_ms=191183`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="d8d39c8c33cce65e685f9c0b65356f58"`

```json
{"timestamp": "2026-12-22T16:00:45.752187873Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "manual", "msg": "planning_request_opened", "request_id": "d8d39c8c33cce65e685f9c0b65356f58", "run_id": "c6c95350018e4dca7f2ee2523b26155d", "service": "ai-travel-planner", "session_id": "sess-3769e5186d265d28", "violations_blocked": 0}
{"timestamp": "2026-12-22T16:03:56.936520118Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 191183, "edits_before_save": 3, "event": "planning_plan_saved", "level": "INFO", "mode": "manual", "msg": "planning_plan_saved", "request_id": "d8d39c8c33cce65e685f9c0b65356f58", "run_id": "c6c95350018e4dca7f2ee2523b26155d", "service": "ai-travel-planner", "session_id": "sess-3769e5186d265d28", "violations_blocked": 0}
```

### `c4-03` — Agent

- Draft / Request ID: `6a6c4ed00ca044f882cc5d86031e9a7d`
- Session ID: `sess-a2e2d920c079223f`
- Candidate Run ID: `394b8ae835ead1d3b2a29047ccaa44ff` · Schedule Run ID: `7ab4b9069cbd45b7857d0720d15c9196`
- Duration: `121.53` seconds (`duration_ms=121527`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="6a6c4ed00ca044f882cc5d86031e9a7d"`

```json
{"timestamp": "2026-12-22T23:09:13.698973689Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "agent", "msg": "planning_request_opened", "request_id": "6a6c4ed00ca044f882cc5d86031e9a7d", "run_id": "394b8ae835ead1d3b2a29047ccaa44ff", "service": "ai-travel-planner", "session_id": "sess-a2e2d920c079223f", "violations_blocked": 0}
{"timestamp": "2026-12-22T23:11:15.228126983Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 121527, "edits_before_save": 2, "event": "planning_plan_saved", "level": "INFO", "mode": "agent", "msg": "planning_plan_saved", "request_id": "6a6c4ed00ca044f882cc5d86031e9a7d", "run_id": "7ab4b9069cbd45b7857d0720d15c9196", "service": "ai-travel-planner", "session_id": "sess-a2e2d920c079223f", "violations_blocked": 0}
```

### `c4-03` — Manual

- Draft / Request ID: `59af5f46aae6298f6caff54f3ed4e75e`
- Session ID: `sess-0b027c7a44a90ad1`
- Run ID: `f7b57c06b1b6754db570df2eb40c6a5b`
- Duration: `183.51` seconds (`duration_ms=183506`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="59af5f46aae6298f6caff54f3ed4e75e"`

```json
{"timestamp": "2026-12-22T23:13:03.188217788Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "manual", "msg": "planning_request_opened", "request_id": "59af5f46aae6298f6caff54f3ed4e75e", "run_id": "f7b57c06b1b6754db570df2eb40c6a5b", "service": "ai-travel-planner", "session_id": "sess-0b027c7a44a90ad1", "violations_blocked": 0}
{"timestamp": "2026-12-22T23:16:06.685222885Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 183506, "edits_before_save": 5, "event": "planning_plan_saved", "level": "INFO", "mode": "manual", "msg": "planning_plan_saved", "request_id": "59af5f46aae6298f6caff54f3ed4e75e", "run_id": "f7b57c06b1b6754db570df2eb40c6a5b", "service": "ai-travel-planner", "session_id": "sess-0b027c7a44a90ad1", "violations_blocked": 3}
```

### `c4-04` — Agent

- Draft / Request ID: `22cbab9d9e1ed2c3c812d89f68b44b84`
- Session ID: `sess-9616ed0667864e1b`
- Candidate Run ID: `903a9c703ed75a5d4b0cc9633d1ac929` · Schedule Run ID: `b51f94a3f47e232c17371c3f3ea718f4`
- Duration: `27.10` seconds (`duration_ms=27104`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="22cbab9d9e1ed2c3c812d89f68b44b84"`

```json
{"timestamp": "2026-12-22T23:26:37.055891401Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "agent", "msg": "planning_request_opened", "request_id": "22cbab9d9e1ed2c3c812d89f68b44b84", "run_id": "903a9c703ed75a5d4b0cc9633d1ac929", "service": "ai-travel-planner", "session_id": "sess-9616ed0667864e1b", "violations_blocked": 0}
{"timestamp": "2026-12-22T23:27:04.159526117Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 27104, "edits_before_save": 0, "event": "planning_plan_saved", "level": "INFO", "mode": "agent", "msg": "planning_plan_saved", "request_id": "22cbab9d9e1ed2c3c812d89f68b44b84", "run_id": "b51f94a3f47e232c17371c3f3ea718f4", "service": "ai-travel-planner", "session_id": "sess-9616ed0667864e1b", "violations_blocked": 0}
```

### `c4-04` — Manual

- Draft / Request ID: `2d6f666f3c8fe021db3f9c993bc487cc`
- Session ID: `sess-b581e577e0cd7d16`
- Run ID: `13e71c37b65f4ba35ec620d305bc079f`
- Duration: `151.56` seconds (`duration_ms=151557`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="2d6f666f3c8fe021db3f9c993bc487cc"`

```json
{"timestamp": "2026-12-22T23:23:20.453419898Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "manual", "msg": "planning_request_opened", "request_id": "2d6f666f3c8fe021db3f9c993bc487cc", "run_id": "13e71c37b65f4ba35ec620d305bc079f", "service": "ai-travel-planner", "session_id": "sess-b581e577e0cd7d16", "violations_blocked": 0}
{"timestamp": "2026-12-22T23:25:52.008716326Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 151557, "edits_before_save": 7, "event": "planning_plan_saved", "level": "INFO", "mode": "manual", "msg": "planning_plan_saved", "request_id": "2d6f666f3c8fe021db3f9c993bc487cc", "run_id": "13e71c37b65f4ba35ec620d305bc079f", "service": "ai-travel-planner", "session_id": "sess-b581e577e0cd7d16", "violations_blocked": 0}
```

### `c4-05` — Agent

- Draft / Request ID: `ef07faf42d8cabe94a51e33b193c897d`
- Session ID: `sess-f3987f90fdad99d4`
- Candidate Run ID: `bba349d71e94d9211c344af15d7c49b1` · Schedule Run ID: `1c9025375b245665d2fd3ecd2d71107d`
- Duration: `193.63` seconds (`duration_ms=193634`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="ef07faf42d8cabe94a51e33b193c897d"`

```json
{"timestamp": "2026-12-22T16:14:10.126461702Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "agent", "msg": "planning_request_opened", "request_id": "ef07faf42d8cabe94a51e33b193c897d", "run_id": "bba349d71e94d9211c344af15d7c49b1", "service": "ai-travel-planner", "session_id": "sess-f3987f90fdad99d4", "violations_blocked": 0}
{"timestamp": "2026-12-22T16:17:23.762742624Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 193634, "edits_before_save": 1, "event": "planning_plan_saved", "level": "INFO", "mode": "agent", "msg": "planning_plan_saved", "request_id": "ef07faf42d8cabe94a51e33b193c897d", "run_id": "1c9025375b245665d2fd3ecd2d71107d", "service": "ai-travel-planner", "session_id": "sess-f3987f90fdad99d4", "violations_blocked": 0}
```

### `c4-05` — Manual

- Draft / Request ID: `f37f70eb08cdae81721cc413390bb6c8`
- Session ID: `sess-d7fc3c32ed3c3d45`
- Run ID: `555e40f1240d582bf1656e0a4ff18f69`
- Duration: `95.43` seconds (`duration_ms=95430`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="f37f70eb08cdae81721cc413390bb6c8"`

```json
{"timestamp": "2026-12-22T16:18:57.061980178Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "manual", "msg": "planning_request_opened", "request_id": "f37f70eb08cdae81721cc413390bb6c8", "run_id": "555e40f1240d582bf1656e0a4ff18f69", "service": "ai-travel-planner", "session_id": "sess-d7fc3c32ed3c3d45", "violations_blocked": 0}
{"timestamp": "2026-12-22T16:20:32.490713306Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 95430, "edits_before_save": 4, "event": "planning_plan_saved", "level": "INFO", "mode": "manual", "msg": "planning_plan_saved", "request_id": "f37f70eb08cdae81721cc413390bb6c8", "run_id": "555e40f1240d582bf1656e0a4ff18f69", "service": "ai-travel-planner", "session_id": "sess-d7fc3c32ed3c3d45", "violations_blocked": 0}
```

### `c4-06` — Agent

- Draft / Request ID: `21b4959a9266e6880ea932f05a88f43a`
- Session ID: `sess-782ec483c5e6ee6c`
- Candidate Run ID: `4a41af3cd2aa105ab659e4bf8ca242cc` · Schedule Run ID: `c9fa50f73e8890d7ef22824872db362f`
- Duration: `96.72` seconds (`duration_ms=96725`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="21b4959a9266e6880ea932f05a88f43a"`

```json
{"timestamp": "2026-12-22T23:38:14.324285286Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "agent", "msg": "planning_request_opened", "request_id": "21b4959a9266e6880ea932f05a88f43a", "run_id": "4a41af3cd2aa105ab659e4bf8ca242cc", "service": "ai-travel-planner", "session_id": "sess-782ec483c5e6ee6c", "violations_blocked": 0}
{"timestamp": "2026-12-22T23:39:51.040660927Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 96725, "edits_before_save": 1, "event": "planning_plan_saved", "level": "INFO", "mode": "agent", "msg": "planning_plan_saved", "request_id": "21b4959a9266e6880ea932f05a88f43a", "run_id": "c9fa50f73e8890d7ef22824872db362f", "service": "ai-travel-planner", "session_id": "sess-782ec483c5e6ee6c", "violations_blocked": 0}
```

### `c4-06` — Manual

- Draft / Request ID: `47987deed5101d5d3125a0213db2702e`
- Session ID: `sess-21e9012f4b6f1264`
- Run ID: `1adb80d1b3fc9cef0cb3413df811e9ad`
- Duration: `201.74` seconds (`duration_ms=201742`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="47987deed5101d5d3125a0213db2702e"`

```json
{"timestamp": "2026-12-22T23:33:36.488240377Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "manual", "msg": "planning_request_opened", "request_id": "47987deed5101d5d3125a0213db2702e", "run_id": "1adb80d1b3fc9cef0cb3413df811e9ad", "service": "ai-travel-planner", "session_id": "sess-21e9012f4b6f1264", "violations_blocked": 0}
{"timestamp": "2026-12-22T23:36:58.233300354Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 201742, "edits_before_save": 5, "event": "planning_plan_saved", "level": "INFO", "mode": "manual", "msg": "planning_plan_saved", "request_id": "47987deed5101d5d3125a0213db2702e", "run_id": "1adb80d1b3fc9cef0cb3413df811e9ad", "service": "ai-travel-planner", "session_id": "sess-21e9012f4b6f1264", "violations_blocked": 1}
```

### `c4-07` — Agent

- Draft / Request ID: `813b2d46f7406b111230f4a2986070c1`
- Session ID: `sess-474a191729bf812a`
- Candidate Run ID: `e80da2a386bf9a9c02a377570552bbc7` · Schedule Run ID: `5787bee883e286d711a3f22f5627deba`
- Duration: `96.44` seconds (`duration_ms=96444`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="813b2d46f7406b111230f4a2986070c1"`

```json
{"timestamp": "2026-12-22T16:22:50.655244413Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "agent", "msg": "planning_request_opened", "request_id": "813b2d46f7406b111230f4a2986070c1", "run_id": "e80da2a386bf9a9c02a377570552bbc7", "service": "ai-travel-planner", "session_id": "sess-474a191729bf812a", "violations_blocked": 0}
{"timestamp": "2026-12-22T16:24:27.098697622Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 96444, "edits_before_save": 2, "event": "planning_plan_saved", "level": "INFO", "mode": "agent", "msg": "planning_plan_saved", "request_id": "813b2d46f7406b111230f4a2986070c1", "run_id": "5787bee883e286d711a3f22f5627deba", "service": "ai-travel-planner", "session_id": "sess-474a191729bf812a", "violations_blocked": 0}
```

### `c4-07` — Manual

- Draft / Request ID: `f89291bd6147145edd737f0357246ef8`
- Session ID: `sess-e99631c658026a6a`
- Run ID: `b8712d5ac6bd6d3e135a8eac6c35ca83`
- Duration: `96.92` seconds (`duration_ms=96920`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="f89291bd6147145edd737f0357246ef8"`

```json
{"timestamp": "2026-12-22T16:25:35.959908294Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "manual", "msg": "planning_request_opened", "request_id": "f89291bd6147145edd737f0357246ef8", "run_id": "b8712d5ac6bd6d3e135a8eac6c35ca83", "service": "ai-travel-planner", "session_id": "sess-e99631c658026a6a", "violations_blocked": 0}
{"timestamp": "2026-12-22T16:27:12.880638765Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 96920, "edits_before_save": 4, "event": "planning_plan_saved", "level": "INFO", "mode": "manual", "msg": "planning_plan_saved", "request_id": "f89291bd6147145edd737f0357246ef8", "run_id": "b8712d5ac6bd6d3e135a8eac6c35ca83", "service": "ai-travel-planner", "session_id": "sess-e99631c658026a6a", "violations_blocked": 0}
```

### `c4-08` — Agent

- Draft / Request ID: `68d91063f27a78f193bfe676610de0a5`
- Session ID: `sess-ebe3c1f5900170e2`
- Candidate Run ID: `bd221932d00a1cad4fd8f12bb7754206` · Schedule Run ID: `bd815b14a665e7274643be823e34230f`
- Duration: `103.94` seconds (`duration_ms=103938`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="68d91063f27a78f193bfe676610de0a5"`

```json
{"timestamp": "2026-12-22T23:47:03.015124225Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "agent", "msg": "planning_request_opened", "request_id": "68d91063f27a78f193bfe676610de0a5", "run_id": "bd221932d00a1cad4fd8f12bb7754206", "service": "ai-travel-planner", "session_id": "sess-ebe3c1f5900170e2", "violations_blocked": 0}
{"timestamp": "2026-12-22T23:48:46.948371242Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 103938, "edits_before_save": 1, "event": "planning_plan_saved", "level": "INFO", "mode": "agent", "msg": "planning_plan_saved", "request_id": "68d91063f27a78f193bfe676610de0a5", "run_id": "bd815b14a665e7274643be823e34230f", "service": "ai-travel-planner", "session_id": "sess-ebe3c1f5900170e2", "violations_blocked": 0}
```

### `c4-08` — Manual

- Draft / Request ID: `d872121dea52c05b2f4597a12f6ba792`
- Session ID: `sess-fbc39ad81913602d`
- Run ID: `362ad005a88381e40873cda47beaba5c`
- Duration: `178.88` seconds (`duration_ms=178879`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="d872121dea52c05b2f4597a12f6ba792"`

```json
{"timestamp": "2026-12-22T23:43:06.792750295Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "manual", "msg": "planning_request_opened", "request_id": "d872121dea52c05b2f4597a12f6ba792", "run_id": "362ad005a88381e40873cda47beaba5c", "service": "ai-travel-planner", "session_id": "sess-fbc39ad81913602d", "violations_blocked": 0}
{"timestamp": "2026-12-22T23:46:05.662423174Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 178879, "edits_before_save": 4, "event": "planning_plan_saved", "level": "INFO", "mode": "manual", "msg": "planning_plan_saved", "request_id": "d872121dea52c05b2f4597a12f6ba792", "run_id": "362ad005a88381e40873cda47beaba5c", "service": "ai-travel-planner", "session_id": "sess-fbc39ad81913602d", "violations_blocked": 0}
```

### `c4-09` — Agent

- Draft / Request ID: `c8373273545b2774a74d72a25026c20b`
- Session ID: `sess-f8d1a69b595f6787`
- Candidate Run ID: `fdcc70432145e9d4e79889d5273e8db8` · Schedule Run ID: `6cad213c862a2d5ffd0d522ccc0c7c0a`
- Duration: `209.41` seconds (`duration_ms=209411`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="c8373273545b2774a74d72a25026c20b"`

```json
{"timestamp": "2026-12-22T16:29:09.819777844Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "agent", "msg": "planning_request_opened", "request_id": "c8373273545b2774a74d72a25026c20b", "run_id": "fdcc70432145e9d4e79889d5273e8db8", "service": "ai-travel-planner", "session_id": "sess-f8d1a69b595f6787", "violations_blocked": 0}
{"timestamp": "2026-12-22T16:32:39.222718272Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 209411, "edits_before_save": 2, "event": "planning_plan_saved", "level": "INFO", "mode": "agent", "msg": "planning_plan_saved", "request_id": "c8373273545b2774a74d72a25026c20b", "run_id": "6cad213c862a2d5ffd0d522ccc0c7c0a", "service": "ai-travel-planner", "session_id": "sess-f8d1a69b595f6787", "violations_blocked": 0}
```

### `c4-09` — Manual

- Draft / Request ID: `e44f23f7a2131d667e857a97ebffdd45`
- Session ID: `sess-366d311c86eea2a0`
- Run ID: `480b74d38620dae6cc2e50afb510cf7e`
- Duration: `134.19` seconds (`duration_ms=134195`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="e44f23f7a2131d667e857a97ebffdd45"`

```json
{"timestamp": "2026-12-22T16:33:57.001518827Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "manual", "msg": "planning_request_opened", "request_id": "e44f23f7a2131d667e857a97ebffdd45", "run_id": "480b74d38620dae6cc2e50afb510cf7e", "service": "ai-travel-planner", "session_id": "sess-366d311c86eea2a0", "violations_blocked": 0}
{"timestamp": "2026-12-22T16:36:11.195449113Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 134195, "edits_before_save": 5, "event": "planning_plan_saved", "level": "INFO", "mode": "manual", "msg": "planning_plan_saved", "request_id": "e44f23f7a2131d667e857a97ebffdd45", "run_id": "480b74d38620dae6cc2e50afb510cf7e", "service": "ai-travel-planner", "session_id": "sess-366d311c86eea2a0", "violations_blocked": 0}
```

### `c4-10` — Agent

- Draft / Request ID: `ce1bcb926de5548811f9af11bb4c4335`
- Session ID: `sess-d4a7ac9781b8a4b3`
- Candidate Run ID: `eead4c2c5df0b2c8dd273da4c3737293` · Schedule Run ID: `ae6779c1fbeb9ada41a70c0fd3fcd32e`
- Duration: `33.39` seconds (`duration_ms=33387`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="ce1bcb926de5548811f9af11bb4c4335"`

```json
{"timestamp": "2026-12-22T16:42:11.856646101Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "agent", "msg": "planning_request_opened", "request_id": "ce1bcb926de5548811f9af11bb4c4335", "run_id": "eead4c2c5df0b2c8dd273da4c3737293", "service": "ai-travel-planner", "session_id": "sess-d4a7ac9781b8a4b3", "violations_blocked": 0}
{"timestamp": "2026-12-22T16:42:45.243887144Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 33387, "edits_before_save": 0, "event": "planning_plan_saved", "level": "INFO", "mode": "agent", "msg": "planning_plan_saved", "request_id": "ce1bcb926de5548811f9af11bb4c4335", "run_id": "ae6779c1fbeb9ada41a70c0fd3fcd32e", "service": "ai-travel-planner", "session_id": "sess-d4a7ac9781b8a4b3", "violations_blocked": 0}
```

### `c4-10` — Manual

- Draft / Request ID: `51b302c72efea20d134960545d179409`
- Session ID: `sess-4074d88d0c44df2f`
- Run ID: `57adc338c1283362c45817626ab32b21`
- Duration: `157.70` seconds (`duration_ms=157698`)
- Cloud Logging filter: `resource.labels.service_name="ai-travel-planner" AND jsonPayload.request_id="51b302c72efea20d134960545d179409"`

```json
{"timestamp": "2026-12-22T16:38:38.146421222Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 0, "edits_before_save": 0, "event": "planning_request_opened", "level": "INFO", "mode": "manual", "msg": "planning_request_opened", "request_id": "51b302c72efea20d134960545d179409", "run_id": "57adc338c1283362c45817626ab32b21", "service": "ai-travel-planner", "session_id": "sess-4074d88d0c44df2f", "violations_blocked": 0}
{"timestamp": "2026-12-22T16:41:15.843555897Z", "revision": "ai-travel-planner-00013-p5h", "duration_ms": 157698, "edits_before_save": 7, "event": "planning_plan_saved", "level": "INFO", "mode": "manual", "msg": "planning_plan_saved", "request_id": "51b302c72efea20d134960545d179409", "run_id": "57adc338c1283362c45817626ab32b21", "service": "ai-travel-planner", "session_id": "sess-4074d88d0c44df2f", "violations_blocked": 1}
```

## 7. Request details

### `c4-01`

- Source: Team-authored (`evidence/pa5/manual-vs-agent/requests.json`)
- Dates: 2026-12-29
- Daily hours: `08:00` – `18:00`
- Starting point: `p014` — Bưu điện Trung tâm Sài Gòn
- Budget: 300,000 VND (solo)
- Group & interests: Solo (1 member) (`me`: history, culture)
- Tester: Nguyen Duy Thinh (seen before: No)
- Mode first: Agent
- Agent violations blocked (UI) / backend repair rounds: `0` / `0`
- Manual violations blocked (UI): `0`
- Agent edits before Save: `0` (Manual edits: `4`)
- Notes: Agent succeeded with 0 issues (1 stop, 60k/300k). Manual added 4 stops (200k/300k), 0 issues.

### `c4-02`

- Source: Team-authored (`evidence/pa5/manual-vs-agent/requests.json`)
- Dates: 2026-12-23
- Daily hours: `09:00` – `21:00`
- Starting point: `p079` — Chợ Bến Thành
- Budget: 150,000 VND (solo)
- Group & interests: Solo (1 member) (`me`: food, street_food)
- Tester: Nguyen Duy Thinh (seen before: No)
- Mode first: Manual
- Agent violations blocked (UI) / backend repair rounds: `0` / `0`
- Manual violations blocked (UI): `0`
- Agent edits before Save: `0` (Manual edits: `3`)
- Notes: Manual scheduled 3 street-food stops (134k/150k), 0 issues. Agent pinned 1, removed 1, scheduled 1 stop (40k/150k), 0 issues.

### `c4-03`

- Source: Team-authored (`evidence/pa5/manual-vs-agent/requests.json`)
- Dates: 2026-12-24
- Daily hours: `09:00` – `20:00`
- Starting point: `p017` — Phố đi bộ Nguyễn Huệ
- Budget: 900,000 VND total (m1 <= 200,000; m2 <= 400,000; m3 no cap)
- Group & interests: Group (3 members) (`m1`: art; `m2`: food; `m3`: shopping, entertainment)
- Tester: Nguyen Duy Thinh (seen before: No)
- Mode first: Agent
- Agent violations blocked (UI) / backend repair rounds: `0` / `2` (`limit_hit="repair_rounds"`)
- Manual violations blocked (UI): `3`
- Agent edits before Save: `2` (Manual edits: `5`)
- Notes: Agent exhausted 2 auto-fix retries & missed 1 pinned stop; added pinned stop + art stop (3 stops, 510k total / 170k/person, 0 issues). Manual scheduled 4 stops, fixed 1 closure/overlap issue (297k total / 99k/person, 0 issues).

### `c4-04`

- Source: Team-authored (`evidence/pa5/manual-vs-agent/requests.json`)
- Dates: 2026-12-25, 2026-12-26
- Daily hours: `08:30` – `21:00`
- Starting point: `p013` — Dinh Độc Lập
- Budget: 1,600,000 VND total (m1 no cap; m2 no cap; m3 no cap; m4 no cap)
- Group & interests: Group (4 members) (`m1`: nature; `m2`: family; `m3`: food; `m4`: nature, photography)
- Tester: Nguyen Duy Thinh (seen before: No)
- Mode first: Manual
- Agent violations blocked (UI) / backend repair rounds: `0` / `1`
- Manual violations blocked (UI): `0`
- Agent edits before Save: `0` (Manual edits: `7`)
- Notes: Manual scheduled 7 stops across 2 days (1,080k/1,600k, 0 issues). Agent pinned 2, removed 2, generated 2 stops across 2 days (1,356k/1,600k, 0 issues, no edits).

### `c4-05`

- Source: Team-authored (`evidence/pa5/manual-vs-agent/requests.json`)
- Dates: 2026-12-27
- Daily hours: `17:00` – `23:30`
- Starting point: `p017` — Phố đi bộ Nguyễn Huệ
- Budget: 600,000 VND (solo)
- Group & interests: Solo (1 member) (`me`: nightlife, view)
- Tester: Nguyen Duy Thinh (seen before: No)
- Mode first: Agent
- Agent violations blocked (UI) / backend repair rounds: `0` / `2` (`limit_hit="repair_rounds"`)
- Manual violations blocked (UI): `0`
- Agent edits before Save: `1` (Manual edits: `4`)
- Notes: Agent took >60s and hit 2 auto-fix retries alert; added 3rd stop to clear (3 stops, 520k/600k, 0 issues). Manual scheduled 4 stops (520k/600k, 0 issues).

### `c4-06`

- Source: Team-authored (`evidence/pa5/manual-vs-agent/requests.json`)
- Dates: 2026-12-28
- Daily hours: `07:00` – `12:00`
- Starting point: `p020` — Hồ Con Rùa (Công trường Quốc tế)
- Budget: 500,000 VND total (m1 <= 250,000; m2 <= 250,000)
- Group & interests: Group (2 members) (`m1`: cafe; `m2`: religion)
- Tester: Nguyen Duy Thinh (seen before: No)
- Mode first: Manual
- Agent violations blocked (UI) / backend repair rounds: `0` / `2` (`limit_hit="repair_rounds"`)
- Manual violations blocked (UI): `1`
- Agent edits before Save: `1` (Manual edits: `5`)
- Notes: Manual scheduled 4 stops, fixed 1 opening-hours issue (200k/500k, 0 issues). Agent suggested only religion (no cafes) & hit 2 auto-fix retries alert; added 1 cafe stop to cover m1 & clear alert (3 stops, 70k/500k, 0 issues).

### `c4-07`

- Source: Team-authored (`evidence/pa5/manual-vs-agent/requests.json`)
- Dates: 2026-12-30
- Daily hours: `09:00` – `17:00`
- Starting point: `p016` — Nhà hát Thành phố Hồ Chí Minh
- Budget: 500,000 VND (solo)
- Group & interests: Solo (1 member) (`me`: nature, photography)
- Tester: Nguyen Duy Thinh (seen before: No)
- Mode first: Agent
- Agent violations blocked (UI) / backend repair rounds: `0` / `2` (`limit_hit="repair_rounds"`)
- Manual violations blocked (UI): `0`
- Agent edits before Save: `2` (Manual edits: `4`)
- Notes: Agent hit 2 auto-fix retries alert with 2 stops (60k); added 2 afternoon stops to clear (4 stops, 210k/500k, 0 issues). Manual scheduled 4 stops (60k/500k, 0 issues).

### `c4-08`

- Source: Team-authored (`evidence/pa5/manual-vs-agent/requests.json`)
- Dates: 2026-12-23
- Daily hours: `10:00` – `19:00`
- Starting point: `p079` — Chợ Bến Thành
- Budget: 1,000,000 VND total (m1 <= 100,000; m2 <= 150,000; m3 no cap; m4 no cap; m5 no cap)
- Group & interests: Group (5 members) (`m1`: food; `m2`: shopping; `m3`: food; `m4`: local_life; `m5`: shopping)
- Tester: Nguyen Duy Thinh (seen before: No)
- Mode first: Manual
- Agent violations blocked (UI) / backend repair rounds: `0` / `2` (`limit_hit="repair_rounds"`)
- Manual violations blocked (UI): `0`
- Agent edits before Save: `1` (Manual edits: `4`)
- Notes: Manual scheduled 4 stops (425k total / 85k/person, 0 issues). Agent hit 2 auto-fix retries alert with 2 free stops; added 1 budget food stop to clear (3 stops, 360k total / 72k/person, 0 issues).

### `c4-09`

- Source: Team-authored (`evidence/pa5/manual-vs-agent/requests.json`)
- Dates: 2026-12-24
- Daily hours: `13:00` – `22:00`
- Starting point: `p099` — Phố ẩm thực Vĩnh Khánh
- Budget: 350,000 VND (solo)
- Group & interests: Solo (1 member) (`me`: street_food, local_life)
- Tester: Nguyen Duy Thinh (seen before: No)
- Mode first: Agent
- Agent violations blocked (UI) / backend repair rounds: `0` / `2` (`limit_hit="repair_rounds"`)
- Manual violations blocked (UI): `0`
- Agent edits before Save: `2` (Manual edits: `5`)
- Notes: Agent hit 2 auto-fix retries & missed 1 pinned stop; added pinned stop + 1 more (4 stops, 235k/350k, 0 issues). Manual scheduled 4 stops (270k/350k, 0 issues).

### `c4-10`

- Source: Team-authored (`evidence/pa5/manual-vs-agent/requests.json`)
- Dates: 2026-12-25, 2026-12-26
- Daily hours: `08:00` – `17:00`
- Starting point: `p004` — Bảo tàng Thành phố Hồ Chí Minh
- Budget: 700,000 VND (solo)
- Group & interests: Solo (1 member) (`me`: art, history)
- Tester: Nguyen Duy Thinh (seen before: No)
- Mode first: Manual
- Agent violations blocked (UI) / backend repair rounds: `0` / `0`
- Manual violations blocked (UI): `1`
- Agent edits before Save: `0` (Manual edits: `7`)
- Notes: Manual scheduled 6 stops across 2 days (fixed 1 lunch-closure issue; 520k/700k, 0 issues). Agent pinned 2, scheduled only those 2 stops across 2 days (140k/700k, 0 issues).

## 8. Where the agent lost

The agent was slower than manual mode on three requests (`c4-05`, `c4-09`, and `c4-01`). The two clearest losses illustrate the same underlying bottleneck:

### Primary loss: `c4-05` (evening nightlife/view solo trip — `2.03x` slower)

- **Agent time:** `193.63 s` (`draftId`: `ef07faf42d8cabe94a51e33b193c897d`, schedule `run_id`: `1c9025375b245665d2fd3ecd2d71107d`)
- **Manual time:** `95.43 s` (`draftId`: `f37f70eb08cdae81721cc413390bb6c8`, `run_id`: `555e40f1240d582bf1656e0a4ff18f69`)
- **Agent edits before Save:** `1` (after hitting `repair_rounds=2`, `limit_hit="repair_rounds"`)
- **Why the agent lost:** `c4-05` has a late-evening time window (`17:00–23:30`) where fewer catalog venues remain open. The backend scheduler exhausted both automatic repair rounds (`limit_hit="repair_rounds"`, logged on `run_id=1c9025375b245665d2fd3ecd2d71107d`) and surfaced a repair alert with an under-filled schedule. The tester had to read the alert, inspect evening opening hours, and manually add a 3rd stop to reach a clean 3-stop itinerary (520k/600k). In Manual mode, the tester already knew the late-evening constraint and directly picked 4 open evening venues in 95.43 s.

### Secondary loss: `c4-09` (afternoon/evening street food solo trip — `1.56x` slower)

- **Agent time:** `209.41 s` (`draftId`: `c8373273545b2774a74d72a25026c20b`, schedule `run_id`: `6cad213c862a2d5ffd0d522ccc0c7c0a`)
- **Manual time:** `134.19 s` (`draftId`: `e44f23f7a2131d667e857a97ebffdd45`, `run_id`: `480b74d38620dae6cc2e50afb510cf7e`)
- **Agent edits before Save:** `2` (after hitting `repair_rounds=2`, `limit_hit="repair_rounds"`)
- **Why the agent lost:** The agent exhausted its 2 repair rounds (`limit_hit="repair_rounds"`) and dropped a stop the tester had pinned during Confirmation 1/2. Recovering the dropped pinned stop and adding a 4th stop manually took 2 edits and pushed total time to 209.41 s — over a minute slower than Manual mode (134.19 s).

### Overall pattern across the 10 requests

Across all 10 requests, the agent won decisively when it produced a valid schedule without exhausting repairs (`c4-04`: `0.18x`, `c4-02`: `0.21x`, `c4-10`: `0.21x`) or on multi-member group requests where manual planning took >150–200 s (`c4-06`: `0.48x`, `c4-08`: `0.58x`, `c4-03`: `0.66x`). However, 6 of 10 agent runs hit `limit_hit="repair_rounds"`, adding both repair latency and manual recovery effort that pushed the overall median to `0.6217` (above the `0.50` target).

## 9. Reproduction for grader

Recommended single request to repeat in both modes:

- **Request ID to repeat:** `c4-02` (simple 1-day solo food/street-food request — requires only 1 member account and no multi-account group setup)
- **Production URL:** `https://ai-travel-planner-811732902604.asia-southeast1.run.app`
- **Commit / revision:** `b761771c4221d7f4d49acfbbc932420208d26bf6` / `ai-travel-planner-00013-p5h`
- **Account role:** Primary `member` account from `ACCESS.md`
- **Required input:**
  - Interests on Account page: `food`, `street_food`
  - Group budget: `150,000 VND` (solo 1-member group)
  - Date: `2026-12-23` · Daily hours: `09:00` – `21:00`
  - Starting place: `p079` (**Chợ Bến Thành**)
- **How to find both runs in Cloud Logging:**
  - Copy the `<draftId>` from the browser URL (`/drafts/<draftId>`) for each run, then query:
    ```text
    resource.type="cloud_run_revision"
    AND resource.labels.service_name="ai-travel-planner"
    AND (jsonPayload.msg="planning_request_opened" OR jsonPayload.msg="planning_plan_saved")
    AND jsonPayload.request_id="<draftId>"
    ```
  - Or query all recent planning-session events during your test window:
    ```text
    resource.type="cloud_run_revision"
    AND resource.labels.service_name="ai-travel-planner"
    AND (jsonPayload.msg="planning_request_opened" OR jsonPayload.msg="planning_plan_saved")
    ```

## 10. Evidence checklist

- [x] All 10 requests are listed.
- [x] Both modes were run for every request.
- [x] Mode order alternated (verified by Cloud Logging UTC timestamps).
- [x] Times came from system events/logs (`planning_request_opened` → `planning_plan_saved`).
- [x] Raw event lines are included for all 20 runs.
- [x] Violations (and backend repair rounds) are recorded for both modes.
- [x] Agent edit count is recorded for every request.
- [x] Median ratio is calculated (`0.6217`).
- [x] Target result is stated honestly (`<= 0.5` not met).
- [x] At least one agent-lost request is explained with log evidence (`c4-05` and `c4-09`).
- [x] Grader reproduction steps and log query are documented (`c4-02`).
- [x] No secret or personal data is included in any log line.
