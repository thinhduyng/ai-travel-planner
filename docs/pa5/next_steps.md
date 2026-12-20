# PA#5 Next Steps

## Production target

Production runs on **Google Cloud Run**, not Render.

- **Project:** `atp-travel-planner-14245`
- **Service:** `ai-travel-planner`
- **Region:** `asia-southeast1`
- **Image registry:** Artifact Registry
- **Deployment workflow:** `.github/workflows/deploy.yml`
- **Deployment trigger:** successful CI after a push to `main`

The workflow builds an image tagged with the pushed commit SHA and deploys it to Cloud Run. It does not deploy from a `pa5` tag directly.

## 1. Verify the current deployment

In GitHub Actions and Google Cloud, confirm:

- The latest `CI` workflow passed.
- The latest `Deploy` workflow passed.
- Cloud Run is serving the expected commit SHA.
- The service is reachable over HTTPS.
- Database configuration, model configuration, weather configuration, allowed origins, and Secret Manager bindings are correct.

Record the public URL, deployed commit SHA, Cloud Run revision, and deployment timestamp.

Do not create the `pa5` tag until the deployed commit is verified.

## 2. Test the required product flows

Test these flows against the public deployment:

- Place details: description, photos, map, menu, and prices.
- Login and profile interests.
- Want-to-go place, check-in, visits map, and review validation.
- Group invitation, group total, and per-member cap.
- Rain and public-holiday effects on generated plans.
- Manual mode using the same data and validator as agent mode.
- Two accounts editing the same schedule without silent overwrites.
- Problem reports appearing in the report list and linking to the run log.
- Member moment posts, business promotional posts, admin approval, likes, and comments.
- Travel-companion opt-in, match score, block, and report.
- Agent confirmations, Save validation, and private drafts before Save.

Also recheck the PA3/PA4 requirements: agent tools, two confirmations, backend validation, no publication before Save, two repair rounds, 12 tool calls, and 90 seconds.

## 3. Verify logs, traces, metrics, and alerts

Run one production agent plan and record:

- Run ID and timestamp.
- Structured log lines for that run.
- Every tool call, duration, and structure-validity result.
- Every model call, model name, token count, and cost.
- Repair rounds and final validator run.
- Dashboard metrics for plans per hour, p50/p90 duration, valid tool-call share, repairs, blocked violations, limit stops, model errors/timeouts, and spend.
- The SLO and alert history, including at least one fired alert.

Logs must include level, timestamp, service, and run ID. They must not contain names, emails, account IDs, credentials, API keys, or personal prompts.

## 4. Run the 10-request comparison

Create `docs/manual-vs-agent.md` with ten requests. For each request, include:

- Request ID, dates, hours, starting point, budget, and group.
- Whether it came from the dev set or was team-authored.
- The person who ran it and whether they had seen it before.
- Both agent and manual runs, alternating which mode runs first.
- Application-event timing from request open to Save.
- Raw event lines for both runs.
- Validator violations and agent schedule edits.

Calculate the median `agent time / manual time`, state whether the result meets the `<= 0.5` target, and explain at least one request where the agent was slower or needed more edits.

## 5. Write the post-mortem

Create `docs/postmortem/YYYY-MM-DD-<slug>.md` for a real incident in production, staging, CI, or a clearly identified fault-injection rehearsal.

Include:

1. Summary.
2. Impact: affected users, count, duration, and whether a wrong schedule was shown.
3. Timeline with timezone and evidence for every entry.
4. Detection method, delay, and whether the current alert would catch it.
5. Root cause mechanism.
6. Fix commit or pull request and verification evidence.
7. Follow-up actions with owners and statuses.

At least one follow-up must be completed, and at least one must change detection, metrics, tests, or validation.

## 6. Create the PA5 submission documents

Create or update:

- `PA5.md`
- `docs/manual-vs-agent.md`
- `docs/postmortem/<date>-<slug>.md`
- `SELF_ASSESSMENT_REPORT.md`
- `AI-LOG.md`

`PA5.md` must include the Cloud Run URL, version endpoint/footer, deployment steps, rollback steps, product-owner cuts and decision links, observability links, SLO and alert, walkthrough link, manual-comparison link, and post-mortem link.

`SELF_ASSESSMENT_REPORT.md` needs one evidence-backed row for each of the six rubric criteria, a total matching the zip filename, and a short section describing what was not completed.

## 7. Record the required walkthrough video

PA#5 requires **one continuous screen recording of at most 12 minutes**. Record it after the final release has been deployed and after the `pa5` tag has been created.

The recording must show:

- The required product flows from criterion 2.
- One agent run for a group.
- The public deployment operating on the tagged release.

Use an unlisted video if needed. Add the video URL to `PA5.md`. The video is not scored separately, but it is required submission evidence and is the fallback for criteria 2 and 3 if the deployment is unavailable during marking.

## 8. Run the final release

After the final code and documents are ready:

1. Open and merge the final PR into `main`.
2. Wait for CI to pass.
3. Wait for the Deploy workflow to pass.
4. Verify that Cloud Run serves the exact final commit SHA.
5. Run a final smoke test and record the result.
6. Record the walkthrough after this deployment.

Then tag the already-deployed commit:

```bash
git fetch origin main
git checkout main
git pull origin main
git tag pa5 <verified-deployed-commit-sha>
git push origin pa5
```

## 8. Prepare access and submit

Create `ACCESS.md` locally with marking accounts for the member, second member, business, and admin roles, plus read-only observability access. It is already ignored by Git and must not be committed.

Package the repository, including `.git`, as:

```text
<StudentID1>-<StudentID2>-<StudentID3>_<self-assessed-total>.zip
```

Keep the tagged Cloud Run deployment running through the marking window ending December 31, 2026 at 22:00.

## Immediate next action

First verify the latest CI run, Deploy run, and Cloud Run revision. Confirm the deployed commit SHA before proceeding with the final PA5 tag or submission package.
