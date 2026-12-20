# Self-assessment — PA#5

Submitted by:
- **23127122 — Nguyễn Duy Thịnh**
- **23127357 — Lê Anh Duy**
- **23127487 — Thôi Đặng Trường Thọ**

Total we claim: **NOT YET SELF-ASSESSED** / 100

| Criterion | Max | We claim | Evidence and current limitation |
|---|---:|---:|---|
| 1. Public deployment of `pa5` | 10 | **NOT YET SELF-ASSESSED** | Cloud Run service and previous deployment evidence are recorded in `evidence/pa5/deployment/cloud-run-revision.md`. The current working tree is not deployed or verified through `/version`; `BUILD_COMMIT` workflow wiring, four role accounts, `ACCESS.md`, final tag, and walkthrough remain pending. |
| 2. The rest of the scope | 25 | **NOT YET SELF-ASSESSED** | Existing backend slices and local fixes are documented in `PA5.md` and `pa5-audit-report.html`. Manual mode, group draft routing, and place activity UI have local tests. Collaborative editing, remaining reports/posts/companions UI, holiday integration, place-photo policy, and production verification remain incomplete. |
| 3. Logs, metrics and traces | 20 | **NOT YET SELF-ASSESSED** | Local structured telemetry emits privacy-safe lifecycle events with opaque run IDs, safe tool names, model token totals, repair counts, bounded error classes, and finish aggregates. Draft-save/validator events are implemented and locally tested; production dashboard, SLO, alert history, and read-only observability access are not verified. |
| 4. Agent versus manual mode | 15 | **NOT YET SELF-ASSESSED** | `docs/manual-vs-agent.md` remains a measurement template. No production/staging set of ten alternating pairs, system timing records, median ratio, or agent-lost case has been collected. |
| 5. Incident post-mortem | 20 | **NOT YET SELF-ASSESSED** | `docs/postmortem/2026-12-13-gemini-rpm-limit.md` and `evidence/pa5/postmortem/incident-evidence.md` document the development/evaluation Gemini 429 incident with verified fix and rerun commit references. This is not a production outage claim. |
| 6. `AI-LOG.md` | 10 | **NOT YET SELF-ASSESSED** | `AI-LOG.md` contains PA5 planning, implementation, verification, rejected-scope, and assistant-error entries. Final deployment, observability, manual-versus-agent, and measured production-cost entries cannot be completed before the corresponding evidence exists. |
| **Total** | **100** | **NOT YET SELF-ASSESSED** | Do not use this file as a numeric submission score until the team completes the production evidence and human review. |

## What we completed locally

- Preserved manual planning mode and verified that manual confirmation does not invoke AI scheduling.
- Added group-scoped draft route matching while preserving the legacy draft route.
- Added Docker build identity support and `/version` tests for configured and fallback commits.
- Added structured JSON agent lifecycle telemetry with privacy-safe fields and opaque run IDs.
- Added authenticated place activity UI/API wiring with loading, empty, success, and error states.
- Passed non-race `go test ./...`, frontend tests, TypeScript typecheck, frontend build, lint, vet, format check, generated-output check, and `git diff --check` locally.

## What we did not manage

- The current working tree has not been deployed and verified on Cloud Run.
- The deploy workflow has not yet been changed to pass `BUILD_COMMIT` because workflow changes require the authorized deployment owner.
- Windows race-enabled tests remain blocked by ThreadSanitizer allocation error 87; the test assertions themselves pass in the non-race suite.
- Production dashboard, SLO, alert firing, four role accounts, `ACCESS.md`, walkthrough video, and manual-versus-agent measurements remain unverified.
- Draft-save/validator telemetry is implemented through the shared telemetry package; no production metrics or costs were invented.

## Assistant mistakes caught during this work

- A first `make generate-check` implementation treated any changed file under `api/` as generated-code drift. The check failed even though `api/internal/api/api.gen.go` was unchanged. The Makefile was corrected to compare only the generated output, and `make generate-check` then passed.
- An initial frontend verification command was run from `api/`, where `package.json` was absent. The command failed with `ENOENT`; it was rerun from `web/` and passed.
