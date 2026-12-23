# PA#5 Final Build and Operations

## Team

- Student IDs/names: `23127122 — Nguyễn Duy Thịnh; 23127357 — Lê Anh Duy; 23127487 — Thôi Đặng Trường Thọ`
- Submission total claimed: `NOT YET SELF-ASSESSED`

## Production deployment

- Platform: Google Cloud Run
- Project: `atp-travel-planner-14245`
- Service: `ai-travel-planner`
- Region: `asia-southeast1`
- Public URL: `https://ai-travel-planner-sd6hcqar5q-as.a.run.app`
- Version endpoint: `GET /version` exists in the current source; the deployed revision has not been re-verified against it.
- Tagged commit: `NOT VERIFIED FOR THE CURRENT WORKING TREE`
- Cloud Run revision in the last evidence record: `ai-travel-planner-00004-jqw`
- Deployed commit in the last evidence record: `2601650e2d3a789d8c83d094c01a162cb3f7525e`
- Artifact image in the last evidence record: `asia-southeast1-docker.pkg.dev/atp-travel-planner-14245/cloud-run-source-deploy/ai-travel-planner:2601650e2d3a789d8c83d094c01a162cb3f7525e`

The last verified deployment is documented in [`evidence/pa5/deployment/cloud-run-revision.md`](evidence/pa5/deployment/cloud-run-revision.md). It predates the current un-deployed PA5 backend slices, so it must not be presented as the deployed version of this working tree.

## Deployment procedure

1. Run the repository quality checks from the repository root. On Windows, the race-enabled `make check` may fail before assertions because ThreadSanitizer cannot allocate its shadow memory; CI remains the authoritative race check.
2. Build and publish the container through the approved Cloud Run deployment path. The deploy workflow must pass the source SHA to the image build:

   ```bash
   docker build --build-arg BUILD_COMMIT="$SOURCE_SHA" -t "$IMAGE" .
   ```

3. Verify `/health`, `/version`, role flows, and structured telemetry records against the deployed commit. Do not mark the release verified until `/version.commit` equals the deployed source SHA.

CI run and deploy run from the last evidence record:

- CI: <https://github.com/thinhduyng/ai-travel-planner/actions/runs/49570008816>
- Deploy: <https://github.com/thinhduyng/ai-travel-planner/actions/runs/49570278429>

Runtime configuration is stored in Cloud Run environment configuration; secret values are not reproduced here.

## Rollback procedure

Rollback is not re-verified for the current working tree.

```bash
gcloud run services update-traffic ai-travel-planner \
  --project=atp-travel-planner-14245 \
  --region=asia-southeast1 \
  --to-revisions=<PREVIOUS_VERIFIED_REVISION>=100
```

## Product scope and status

## Product-owner cuts

No Product Owner decision cutting the AI companion score is recorded in this repository. The companion score remains an in-scope requirement. The deployment uses the Gemini-backed scorer when `LLM_API_KEY` is configured and keeps the deterministic interest-overlap score as an availability fallback.

Implemented and tested in the current source:

- local PA5 Criteria 2–3 slices: manual planning-mode preservation, place activity UI wiring, deployment build identity support, and structured privacy-safe agent lifecycle telemetry;
- member/business/admin account roles and backend role guards;
- privacy-safe agent run metadata with opaque run IDs and structured logging;
- want-to-go, check-ins, visit-map projection, reviews, and admin review moderation;
- public deterministic holiday endpoint;
- opaque run-linked problem reports and admin report listing;
- moment and business promotion posts with admin approval;
- post likes/comments;
- explicit opt-in companion discovery with opaque aliases, Gemini-backed interest scoring, and deterministic fallback;
- manual planning mode preserving the selected trip dates, hours, and starting place before the draft opens.

Not implemented or not verified:

- public deployment verification of the ten Criterion 2 flows;
- persistent/query API for agent telemetry beyond structured logs;
- production verification of draft-save/validator telemetry; local `draft_validation` and `draft_saved` events now use the shared telemetry package;
- production dashboard, SLO, alert firing, and ten-request manual-versus-agent measurement;
- deployed verification of the current working tree;
- final `pa5` tag pointing to the deployed current commit.

## Observability

- Structured application sink: `slog` records privacy-safe aggregate run metadata.
- Dashboard: `NOT CONFIGURED/VERIFIED IN REPOSITORY EVIDENCE`
- SLO and alert history: `NOT CONFIGURED/VERIFIED IN REPOSITORY EVIDENCE`
- Agent run ID used for walkthrough: `NOT AVAILABLE`
- Evidence: [`evidence/pa5/observability/dashboard-slo-alert.md`](evidence/pa5/observability/dashboard-slo-alert.md)

The telemetry implementation never records raw prompts, model output, tool arguments, account IDs, names, emails, credentials, or provider secrets.

## Manual versus agent

See [`docs/manual-vs-agent.md`](docs/manual-vs-agent.md). The file remains a measurement template until the ten alternating production or staging pairs are collected from system events.

- Requests completed: `NOT VERIFIED`
- Median agent/manual ratio: `NOT VERIFIED`
- Target `<= 0.5`: `NOT VERIFIED`

## Incident post-mortem

[`docs/postmortem/2026-12-13-gemini-rpm-limit.md`](docs/postmortem/2026-12-13-gemini-rpm-limit.md)

This records the development/evaluation Gemini free-tier rate-limit incident and its bounded retry/backoff fix. It is not a production outage claim.

## Walkthrough recording

- Video: `NOT RECORDED`
- Duration: `NOT RECORDED`
- Recorded at: `NOT RECORDED`
- Tagged commit: `NOT VERIFIED`

## Evidence index

[`evidence/pa5/README.md`](evidence/pa5/README.md)
