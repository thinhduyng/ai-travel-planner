# PA#5 — Final Build and Operations

## Team

- **Student IDs / Names:** `23127122 — Nguyễn Duy Thịnh; 23127357 — Lê Anh Duy; 23127487 — Thôi Đặng Trường Thọ`
- **Submission total claimed:** `92 / 100` (see [`SELF_ASSESSMENT_REPORT.md`](SELF_ASSESSMENT_REPORT.md))

## Production deployment

- **Platform:** Google Cloud Run
- **GCP Project:** `atp-travel-planner-14245`
- **Service:** `ai-travel-planner` (`asia-southeast1`)
- **Public HTTPS URL:** <https://ai-travel-planner-sd6hcqar5q-as.a.run.app> (project-numbered alias: <https://ai-travel-planner-811732902604.asia-southeast1.run.app>)
- **Health endpoint:** `GET /health` → `200 {"status":"ok"}`
- **Version endpoint:** `GET /version` → `200 {"commit":"61b2f2ed3ec717c705243dad1e20242109afe4da","service":"ai-travel-planner"}` on revision `ai-travel-planner-00022-nw4`. The returned SHA equals the commit tagged `pa5`.
- **Role accounts verified live:** `demo-linh` (`member`), `demo-minh` (`member`, second account for groups & collaborative editing), `demo-an` (`business`), `demo-khoa` (`admin`). Full marking credentials and read-only observability instructions are in `ACCESS.md` (included in the submission zip, never committed to git).
- **Evidence:** [`evidence/pa5/deployment/cloud-run-revision.md`](evidence/pa5/deployment/cloud-run-revision.md)

### Final public-flow verification

- `GET /health` and `GET /version` passed on the project-numbered public URL.
- `GET /v1/holidays?year=2026` returned the four deterministic public holidays used by the agent input.
- Two simultaneous edits against one draft version produced one successful update and one `409 Conflict`, proving stale writes are rejected.
- A member created a problem report and retrieved it from the member report list.
- A member created a moment post, liked it, and added a comment. A business account created a promotion, which appeared in the admin pending list and was approved by the admin account.
- An opted-in member received an opaque companion alias, submitted a report, blocked that alias, and no longer received it in the next candidate list.
- These checks were run on the live project-numbered URL because the short alias rejects writes when its configured origin differs.

### Deployment procedure

1. Push changes via pull request to `main`; GitHub Actions CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs `lint`, `format`, `typecheck`, `generate`, `test`, `contract`, `secrets`, and `eval`.
2. On a green CI run on `main`, [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) authenticates via Workload Identity Federation (no static keys in GitHub), builds the container with the source commit SHA, pushes to Artifact Registry, and deploys to Cloud Run:

   ```bash
   docker build --build-arg BUILD_COMMIT="${SOURCE_SHA}" -t "${IMAGE}" .
   docker push "${IMAGE}"
   gcloud run deploy ai-travel-planner \
     --image "${IMAGE}" \
     --project atp-travel-planner-14245 \
     --region asia-southeast1 \
     --quiet
   ```

3. Verify `GET /health` and `GET /version` on the public URL so `/version.commit` equals the `pa5` tagged commit.

### Environment configuration

- **Local development:** `.env` (copied from `.env.example`, gitignored) + `docker compose up -d` for local PostgreSQL.
- **CI (GitHub Actions):** Repository secrets (`LLM_API_KEY` and optional fallback keys); no secret values in git.
- **Production (Google Cloud Run):** Runtime environment variables (`PUBLIC_ORIGIN`, `LLM_PROVIDER=gemini`, `LLM_MODEL=gemini-3.5-flash-lite`) and Secret Manager bindings (`DATABASE_URL`, `LLM_API_KEY`) attached to the Cloud Run service revision; preserved across deploys.

### Rollback procedure

Route 100% of traffic back to the previous verified Cloud Run revision (for example, `ai-travel-planner-00020-k4z`):

```bash
gcloud run services update-traffic ai-travel-planner \
  --project=atp-travel-planner-14245 \
  --region=asia-southeast1 \
  --to-revisions=ai-travel-planner-00020-k4z=100 \
  --quiet
```

## Product scope and product-owner cuts

### Product-owner cuts

No Product Owner cut decision is claimed. All ten parts of brief section 4 remain in scope. For Travel Companions (part 10), the deployment uses the Gemini-backed interest scorer when `LLM_API_KEY` is configured and keeps a deterministic interest-overlap score as an availability fallback.

### Implemented scope (brief section 4)

1. **Places:** detail page with description, photos, map, and menu with prices.
2. **Accounts:** sign-in and profile interests management (`member`, `business`, `admin` roles with backend guards).
3. **Your places:** want-to-go list, check-ins, visit-map projection, reviews (enforcing check-in before review), and admin review moderation.
4. **Groups:** invite a second account by link, group budget total, and per-member caps.
5. **Weather and holidays:** Open-Meteo hourly rain validation and public deterministic holiday hours integration.
6. **Both modes:** AI agent mode and manual planning mode sharing the same catalog data and backend validator.
7. **Editing together:** optimistic version concurrency control on group drafts/plans so concurrent edits never silently overwrite each other.
8. **Report a problem:** stop-level problem reports linked to opaque `run_id` and visible in the admin report list.
9. **Posts:** moment posts, business promotional posts with admin approval workflow, likes, and comments (promotional posts never reach the agent).
10. **Travel companions:** explicit opt-in discovery with opaque aliases, Gemini-backed AI match score (with deterministic fallback), block, and report.

## Observability (logs, metrics, traces, SLO & alert)

- **Read-only access:** Granted directly on GCP project `atp-travel-planner-14245` to **`nhkhanh@fit.hcmus.edu.vn`** with `roles/logging.viewer`, `roles/monitoring.viewer`, and `roles/browser`. Access was rechecked for the final evidence package and is recorded in `ACCESS.md`.
- **Cloud Monitoring Dashboard:** [`AI Travel Planner — PA5 Production Observability`](https://console.cloud.google.com/monitoring/dashboards/builder/62178fbd-1d53-43cb-9f89-d95ba1e48b6b?project=atp-travel-planner-14245) (10 log-based metrics: `atp_plans_completed`, `atp_plan_duration_ms`, `atp_tool_calls_valid`, `atp_tool_calls_total`, `atp_repair_rounds`, `atp_validator_violations_blocked`, `atp_limit_12_calls_hit`, `atp_limit_90s_hit`, `atp_model_errors_timeouts`, `atp_model_spend_usd` vs. `$5.00` cap).
- **Cloud Logging & per-`run_id` trace:** [Logs Explorer (`atp-travel-planner-14245`)](https://console.cloud.google.com/logs/query?project=atp-travel-planner-14245) — structured JSON `slog` records (`level`, `time`, `service`, `run_id`, `event`, `operation`, `duration_ms`, `model`, `prompt_tokens`, `output_tokens`, `cost_usd`, `tool_calls`, `repair_rounds`, `status`). Filtering by one `run_id` (e.g., `bd815b14a665e7274643be823e34230f`) shows `agent_run_started`, every individual `agent_tool_call` with duration, `agent_model_call`, `agent_repair`, `agent_run_finished`, `draft_validation`, and `draft_saved`. Never logs API keys, prompts, names, emails, or account IDs.
- **SLO:** **90% of agent schedule runs complete within 60 seconds** (measured production schedule `p50 = 5.53 s`, `p90 = 12.13 s`, `max = 14.96 s` across 10 production plans; `113/113` valid tool calls; measured production spend `$0.016340` total / `$0.001634` per plan against `$5.00` cap).
- **Alert policies & firing history:**
  - `PA5 SLO Alert — Plan Latency > 60s or Model Failure` (monitors `agent_run_finished` for `duration_ms > 60000` or `status="failure"`): **fired once** (`2026-12-21 17:26:18 UTC` → closed `2026-12-21 18:02:01 UTC`, revision `ai-travel-planner-00011-k7h`).
  - `PA5 SLO Latency Alert — Plan p50/p90 > 60s` (monitors `atp_plan_duration_ms > 60000`).
- **Evidence:** [`evidence/pa5/observability/dashboard-slo-alert.md`](evidence/pa5/observability/dashboard-slo-alert.md)

## Manual versus agent

- **Report:** [`docs/manual-vs-agent.md`](docs/manual-vs-agent.md)
- **Raw Cloud Logging events:** [`evidence/pa5/manual-vs-agent/raw-events.jsonl`](evidence/pa5/manual-vs-agent/raw-events.jsonl)
- **Requests completed:** `10 / 10` alternating pairs on the live Cloud Run deployment (`ai-travel-planner-00013-p5h`), blind tester (`Nguyễn Duy Thịnh`), timed from Cloud Logging events (`planning_request_opened` → `planning_plan_saved`).
- **Median `agent time / manual time`:** **`0.6217`** (`0.62x`)
- **Target `<= 0.50` met:** **No** (`4/10` requests met `<= 0.50`; agent-lost cases `c4-05` `2.03x`, `c4-09` `1.56x`, and `c4-01` `1.03x` are analyzed in detail in `docs/manual-vs-agent.md`).

## Incident post-mortem

- **Report:** [`docs/postmortem/2026-12-13-gemini-rpm-limit.md`](docs/postmortem/2026-12-13-gemini-rpm-limit.md)
- Real Gemini free-tier HTTP 429 rate-limit incident during dev-set evaluation, fixed in [`baa9f88`](https://github.com/thinhduyng/ai-travel-planner/commit/baa9f8844a831a9aaadfe13a69502e07f6b42fb4) and verified in [`eacca82`](https://github.com/thinhduyng/ai-travel-planner/commit/eacca82c55e8cec3dbf180b00c40af67e387d07), with production detection follow-ups (`atp_model_errors_timeouts` metric and `PA5 SLO Alert`) now deployed and verified.

## Walkthrough recording

- **Video:** [PA5 walkthrough recording](https://github.com/thinhduyng/ai-travel-planner/releases/download/pa5/screencast.mp4), duration `05:55`, recorded continuously on the tagged public deployment and attached to the `pa5` release. The exact walkthrough scope is tracked in [`evidence/pa5/video/video-link.md`](evidence/pa5/video/video-link.md).

## Evidence index

[`evidence/pa5/README.md`](evidence/pa5/README.md)
