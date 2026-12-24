# Cloud Run Revision Evidence

- **Evidence ID:** `DEP-001`
- **Project:** `atp-travel-planner-14245`
- **Service:** `ai-travel-planner`
- **Region:** `asia-southeast1`
- **Public HTTPS URL:** `https://ai-travel-planner-sd6hcqar5q-as.a.run.app` (alias: `https://ai-travel-planner-811732902604.asia-southeast1.run.app`)
- **Verified Commit SHA (tagged `pa5`):** `61b2f2ed3ec717c705243dad1e20242109afe4da`
- **Cloud Run revision:** `ai-travel-planner-00022-nw4` (100% traffic)
- **Artifact image:** `asia-southeast1-docker.pkg.dev/atp-travel-planner-14245/cloud-run-source-deploy/ai-travel-planner:61b2f2ed3ec717c705243dad1e20242109afe4da`
- **CI URL:** <https://github.com/thinhduyng/ai-travel-planner/actions/runs/51362318740>
- **Deploy URL:** <https://github.com/thinhduyng/ai-travel-planner/actions/runs/51477172200>
- **Verified at:** `2026-12-24T00:58:12Z` (`2026-12-24 07:58:12 +07:00`)
- **Verified by:** Automated check via `gcloud run services describe` + HTTPS `curl`

## Checks

- **CI passed:** Yes
- **Deploy passed:** Yes (`.github/workflows/deploy.yml` builds with `--build-arg BUILD_COMMIT="${{ github.event.workflow_run.head_sha }}"`)
- **HTTPS reachable:** Yes
- **Health endpoint passed:** Yes (`GET /health` → `HTTP 200`, `{"status":"ok"}`)
- **Version endpoint verified:** Yes (`GET /version` → `HTTP 200`, `{"commit":"61b2f2ed3ec717c705243dad1e20242109afe4da","service":"ai-travel-planner"}`)
- **Revision matches commit:** Yes (`61b2f2ed3ec717c705243dad1e20242109afe4da`)
- **Active traffic:** `100%` to `ai-travel-planner-00022-nw4`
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

- The finalization PR merged as `61b2f2ed3ec717c705243dad1e20242109afe4da`. Deploy run `51477172200` created revision `ai-travel-planner-00022-nw4`, and tag `pa5` points to that same SHA.
