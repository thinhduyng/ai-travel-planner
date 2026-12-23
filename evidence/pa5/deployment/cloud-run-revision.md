# Cloud Run Revision Evidence

- **Evidence ID:** `DEP-001`
- **Project:** `atp-travel-planner-14245`
- **Service:** `ai-travel-planner`
- **Region:** `asia-southeast1`
- **Public HTTPS URL:** `https://ai-travel-planner-sd6hcqar5q-as.a.run.app` (alias: `https://ai-travel-planner-811732902604.asia-southeast1.run.app`)
- **Verified Commit SHA (pre-tag check):** `957d5b0b6be9ecf7722e7edd98b04d8d670f275e`
- **Cloud Run revision (pre-tag check):** `ai-travel-planner-00020-k4z` (100% traffic)
- **Artifact image:** `asia-southeast1-docker.pkg.dev/atp-travel-planner-14245/cloud-run-source-deploy/ai-travel-planner:957d5b0b6be9ecf7722e7edd98b04d8d670f275e`
- **CI URL:** <https://github.com/thinhduyng/ai-travel-planner/actions/runs/51362318740>
- **Deploy URL:** <https://github.com/thinhduyng/ai-travel-planner/actions/runs/51362580292>
- **Verified at:** `2026-12-23T15:14:11Z` (`2026-12-23 22:14:11 +07:00`)
- **Verified by:** Automated check via `gcloud run services describe` + HTTPS `curl`

## Checks

- **CI passed:** Yes
- **Deploy passed:** Yes (`.github/workflows/deploy.yml` builds with `--build-arg BUILD_COMMIT="${{ github.event.workflow_run.head_sha }}"`)
- **HTTPS reachable:** Yes
- **Health endpoint passed:** Yes (`GET /health` → `HTTP 200`, `{"status":"ok"}`)
- **Version endpoint verified:** Yes (`GET /version` → `HTTP 200`, `{"commit":"957d5b0b6be9ecf7722e7edd98b04d8d670f275e","service":"ai-travel-planner"}`)
- **Revision matches commit:** Yes (`957d5b0b6be9ecf7722e7edd98b04d8d670f275e`)
- **Active traffic:** `100%` to `ai-travel-planner-00020-k4z`
- **Role accounts verified live (`POST /v1/sessions` + `GET /v1/me`):**
  - `demo-linh` → `204` / `200`, `role: "member"`
  - `demo-minh` → `204` / `200`, `role: "member"`
  - `demo-an` → `204` / `200`, `role: "business"`
  - `demo-khoa` → `204` / `200`, `role: "admin"`
- **Secret values exposed in evidence:** `No`

## Commands used

```bash
gcloud run services describe ai-travel-planner \
  --project="atp-travel-planner-14245" \
  --billing-project="atp-travel-planner-14245" \
  --region="asia-southeast1" \
  --format="json(metadata.name,spec.template.spec.containers[0].image,status.url,status.latestReadyRevisionName,status.traffic)" \
  --quiet

curl -fsS https://ai-travel-planner-811732902604.asia-southeast1.run.app/health
curl -fsS https://ai-travel-planner-811732902604.asia-southeast1.run.app/version
```

## Notes

- When the PA#5 finalization PR merges to `main`, `.github/workflows/deploy.yml` automatically deploys a new revision with `BUILD_COMMIT` set to the merged commit SHA, which is then tagged `pa5`.
