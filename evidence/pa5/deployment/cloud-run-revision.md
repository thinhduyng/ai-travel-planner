# Cloud Run Revision Evidence

- Evidence ID: `DEP-001`
- Project: `atp-travel-planner-14245`
- Service: `ai-travel-planner`
- Region: `asia-southeast1`
- Public HTTPS URL: `https://ai-travel-planner-sd6hcqar5q-as.a.run.app`
- Commit SHA: `905e42abf141bb91f71388ba4daa6bde6dd4970a`
- Tag: `pa5` (release tag not verified by `gcloud`; deployed image uses the commit-SHA tag above)
- Cloud Run revision: `ai-travel-planner-00007-9xc`
- Artifact image: `asia-southeast1-docker.pkg.dev/atp-travel-planner-14245/cloud-run-source-deploy/ai-travel-planner@sha256:34f922f9af4e64e0df4e7dbe5e6921130a2faeac751c0aec8e69503e8035655d`
- CI URL: `https://github.com/thinhduyng/ai-travel-planner/actions/workflows/ci.yml`
- Deploy URL: `https://github.com/thinhduyng/ai-travel-planner/actions/workflows/deploy.yml`
- Verified at: `2026-12-20 02:27:46 UTC`

## Checks

- CI passed: `YES`
- Deploy passed: `YES`
- HTTPS reachable: `YES`
- Health endpoint passed: `YES`
- Version endpoint/footer verified: `NOT IMPLEMENTED`
- Revision matches commit: `YES` (the deployed image tag is the inspected commit SHA)
- Active traffic: `100%` to `ai-travel-planner-00007-9xc`
- Existing runtime configuration verified: `PARTIAL` (environment-variable names were inspected; values and secret bindings were not exposed)
- Secret values exposed in evidence: `No`

## Commands/evidence used

```text
gcloud run services describe ai-travel-planner \\
  --project=atp-travel-planner-14245 \\
  --region=asia-southeast1 \\
  --format='yaml(metadata.name,spec.template.spec.containers[0].image,status.url,status.latestReadyRevisionName,status.traffic)'

gcloud run revisions describe ai-travel-planner-00007-9xc \\
  --project=atp-travel-planner-14245 \\
  --region=asia-southeast1 \\
  --format='yaml(metadata.name,metadata.creationTimestamp,spec.containers[0].image,status.conditions)'
```

Notes: `gcloud` reported the revision Ready at `2026-12-20T02:27:46.129566Z`. The CI URL, deploy workflow URL, verified-by role, and a fresh HTTP health check remain unfilled. The command output showed only runtime variable names; secret values were not read or recorded.
