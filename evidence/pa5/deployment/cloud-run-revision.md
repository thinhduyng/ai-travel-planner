# Cloud Run Revision Evidence

- Evidence ID: `DEP-001`
- Project: `<FILL_PROJECT_ID>`
- Service: `<FILL_SERVICE_NAME>`
- Region: `<FILL_REGION>`
- Public HTTPS URL: `<FILL_PRODUCTION_URL>`
- Commit SHA: `<FILL_DEPLOYED_COMMIT_SHA>`
- Tag: `<FILL_TAG_AND_VERIFICATION>`
- Cloud Run revision: `<FILL_REVISION>`
- Artifact image: `<FILL_ARTIFACT_IMAGE>`
- CI URL: `<FILL_CI_URL>`
- Deploy URL: `<FILL_DEPLOY_URL>`
- Verified at: `<FILL_DATETIME_TIMEZONE>`
- Verified by role: `<FILL_ROLE>`

## Checks

- CI passed: `<FILL_YES_NO>`
- Deploy passed: `<FILL_YES_NO>`
- HTTPS reachable: `<FILL_YES_NO>`
- Health endpoint passed: `<FILL_YES_NO>`
- Version endpoint/footer verified: `<FILL_RESULT_AND_COMMIT>`
- Revision matches commit: `<FILL_YES_NO_AND_EVIDENCE>`
- Active traffic: `<FILL_TRAFFIC>`
- Existing runtime configuration verified: `<FILL_STATUS_WITHOUT_SECRET_VALUES>`
- Database connection verified: `<FILL_YES_NO>`
- Model configuration verified: `<FILL_YES_NO>`
- Weather configuration verified: `<FILL_YES_NO>`
- Secret values exposed in evidence: `No`

## Commands/evidence used

```text
gcloud run services describe <SERVICE> \
  --project=<PROJECT_ID> \
  --region=<REGION> \
  --format='yaml(metadata.name,spec.template.spec.containers[0].image,status.url,status.latestReadyRevisionName,status.traffic)'

gcloud run revisions describe <REVISION> \
  --project=<PROJECT_ID> \
  --region=<REGION> \
  --format='yaml(metadata.name,metadata.creationTimestamp,spec.containers[0].image,status.conditions)'

curl -fsS <PRODUCTION_URL>/health
curl -fsS <PRODUCTION_URL>/version
```

## Notes

`<FILL_ONLY_AFTER_DEPLOYMENT_VERIFICATION>`
