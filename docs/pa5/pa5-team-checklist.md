# PA#5 Team Checklist

> Checklist điều phối chung cho team. Chỉ đánh dấu `[x]` khi có evidence thật. Mọi `<FILL_...>` phải được thay trước khi nộp.

## Cách dùng

- Mỗi task có một owner.
- Owner ghi link/file evidence vào cột Evidence.
- Không đánh dấu `Done` chỉ dựa trên code; các mục production phải được kiểm tra trên Cloud Run.
- Trạng thái hợp lệ: `Todo`, `Doing`, `Blocked`, `Done`, `Not implemented`, `Not verified`.
- Không ghi secrets, password, API key, database credential, session token hoặc invitation token vào repo.

## Phân công

| Area | Owner | Backup | Status | Evidence |
|---|---|---|---|---|
| Release/Cloud Run | `<FILL_OWNER>` | `<FILL_BACKUP>` | Todo | `evidence/pa5/deployment/cloud-run-revision.md` |
| Product flows | `<FILL_OWNER>` | `<FILL_BACKUP>` | Todo | `evidence/pa5/product/` |
| Observability | `<FILL_OWNER>` | `<FILL_BACKUP>` | Todo | `evidence/pa5/observability/` |
| Manual vs Agent | `<FILL_OWNER>` | `<FILL_BACKUP>` | Todo | `docs/manual-vs-agent.md` |
| Post-mortem | `<FILL_OWNER>` | `<FILL_BACKUP>` | Done/Open | `docs/postmortem/2026-12-13-gemini-rpm-limit.md` |
| Video | `<FILL_OWNER>` | `<FILL_BACKUP>` | Todo | `evidence/pa5/video/video-link.md` |
| Submission docs | `<FILL_OWNER>` | `<FILL_BACKUP>` | Todo | `PA5.md`, `SELF_ASSESSMENT_REPORT.md` |
| Packaging/submission | `<FILL_OWNER>` | `<FILL_BACKUP>` | Todo | `<FILL_ZIP_PATH>` |

## 1. Release and deployment

- [ ] Owner assigned.
- [ ] Final PR merged into `main`.
- [ ] CI passed for final commit.
- [ ] Deploy workflow passed.
- [ ] Cloud Run service `ai-travel-planner` is healthy.
- [ ] Public HTTPS URL works: `<FILL_PRODUCTION_URL>`.
- [ ] Deployed commit SHA recorded: `<FILL_COMMIT_SHA>`.
- [ ] Cloud Run revision recorded: `<FILL_REVISION>`.
- [ ] Artifact image recorded: `<FILL_IMAGE_URL>`.
- [ ] Runtime configuration verified without exposing values.
- [ ] Database connection verified.
- [ ] Model configuration verified.
- [ ] Weather configuration verified.
- [ ] Secret Manager bindings verified.
- [ ] Previous revision/image recorded for rollback.
- [ ] Rollback command written in `PA5.md`.
- [ ] Version endpoint/footer checked: `<FILL_VERSION_RESULT>`.

Evidence: [`deployment/cloud-run-revision.md`](../../evidence/pa5/deployment/cloud-run-revision.md)

## 2. Marking access

- [ ] Primary member account works.
- [ ] Second member account works.
- [ ] Business account works.
- [ ] Admin account works.
- [ ] Observability read-only access works.
- [ ] Local `ACCESS.md` created.
- [ ] `ACCESS.md` is ignored by Git.
- [ ] `git ls-files ACCESS.md` returns no result.
- [ ] No real personal password is used.

## 3. Product flows on Cloud Run

Record tester, timestamp, commit/revision and evidence for every result.

### Places and account

- [ ] Explore/search works.
- [ ] Place detail shows description.
- [ ] Place detail shows photos/image area, if required and implemented.
- [ ] Place detail shows map.
- [ ] Place detail shows menu and prices.
- [ ] Member can sign in.
- [ ] Member can set and save interests.

Evidence: [`product/place-detail.md`](../../evidence/pa5/product/place-detail.md), [`product/account-profile.md`](../../evidence/pa5/product/account-profile.md)

### Groups

- [ ] Group can be created/opened.
- [ ] Group total cap can be set.
- [ ] Personal cap can be set.
- [ ] Invitation can be created.
- [ ] Second member can join.
- [ ] Second member appears in the group.
- [ ] Invitation token is not stored in evidence or logs.

Evidence: [`product/group-caps-invite.md`](../../evidence/pa5/product/group-caps-invite.md)

### Agent and manual planning

- [ ] AI trip setup works.
- [ ] Agent candidates are generated.
- [ ] Draft is visibly private before Save.
- [ ] Candidate can be pinned/removed.
- [ ] Confirmation 1 is explicit.
- [ ] Schedule is generated.
- [ ] Validation result is visible.
- [ ] Schedule can be edited.
- [ ] Confirmation 2/review is explicit.
- [ ] Save is explicit.
- [ ] Saved plan is visible to an authorized group member.
- [ ] Manual mode can select places manually.
- [ ] Manual mode uses the same review/validation path.

Evidence: [`product/agent-save-flow.md`](../../evidence/pa5/product/agent-save-flow.md)

### Additional rubric features

Mark each honestly as `Done`, `Not implemented`, or `Not verified`:

| Feature | Status | Evidence/notes |
|---|---|---|
| Want-to-go place | `<FILL_STATUS>` | `<FILL>` |
| Check-in | `<FILL_STATUS>` | `<FILL>` |
| Visit map | `<FILL_STATUS>` | `<FILL>` |
| Review without check-in refused | `<FILL_STATUS>` | `<FILL>` |
| Review after check-in accepted | `<FILL_STATUS>` | `<FILL>` |
| Rain/public holiday affects plan | `<FILL_STATUS>` | `<FILL>` |
| Concurrent editing warning | `<FILL_STATUS>` | `<FILL>` |
| Stop problem report | `<FILL_STATUS>` | `<FILL>` |
| Report linked to run log | `<FILL_STATUS>` | `<FILL>` |
| Member moment post | `<FILL_STATUS>` | `<FILL>` |
| Business promotional post | `<FILL_STATUS>` | `<FILL>` |
| Admin approval | `<FILL_STATUS>` | `<FILL>` |
| Likes/comments | `<FILL_STATUS>` | `<FILL>` |
| Travel companion opt-in | `<FILL_STATUS>` | `<FILL>` |
| Match score | `<FILL_STATUS>` | `<FILL>` |
| Block/report companion | `<FILL_STATUS>` | `<FILL>` |

## 4. Observability

For one production group agent run, record:

- Run ID: `<FILL_RUN_ID>`
- Request ID: `<FILL_REQUEST_ID>`
- Start: `<FILL_DATETIME_TIMEZONE>`
- End: `<FILL_DATETIME_TIMEZONE>`
- Commit/revision: `<FILL_SHA_REVISION>`

- [ ] Logs searchable by one run ID.
- [ ] Logs contain level, timestamp, service and run ID.
- [ ] Tool calls appear individually.
- [ ] Tool duration is present.
- [ ] Tool structure validity is present.
- [ ] Model name is present.
- [ ] Model token usage or cost is present.
- [ ] Repair rounds are present.
- [ ] Final validator event is present.
- [ ] Model errors are measurable.
- [ ] Rate-limit errors/retries are measurable.
- [ ] Timeouts are measurable.
- [ ] No personal data or secrets appear in logs.
- [ ] Dashboard has all rubric metrics.
- [ ] SLO is written.
- [ ] Alert rule exists.
- [ ] Alert fired and history is accessible, if required.
- [ ] Read-only access is included in local `ACCESS.md`.

Evidence: [`observability/run-metadata.md`](../../evidence/pa5/observability/run-metadata.md), [`observability/dashboard-slo-alert.md`](../../evidence/pa5/observability/dashboard-slo-alert.md)

## 5. Manual versus Agent — 10 requests

- [ ] Ten request IDs selected.
- [ ] Source recorded for each request.
- [ ] Dates/hours/start/budget/group recorded.
- [ ] Person and prior familiarity recorded.
- [ ] Agent and Manual run completed for every request.
- [ ] Mode order alternated.
- [ ] System event timing used, not stopwatch timing.
- [ ] Raw event lines saved for every run.
- [ ] Validator violations recorded.
- [ ] Agent edit count recorded.
- [ ] Agent/manual ratio calculated per request.
- [ ] Median ratio calculated.
- [ ] `<= 0.5` result reported honestly.
- [ ] At least one agent-lost case explained.
- [ ] One request is reproducible for the grader.

File: [`docs/manual-vs-agent.md`](../manual-vs-agent.md)  
Template: [`templates/manual-vs-agent.md.template`](templates/manual-vs-agent.md.template)

## 6. Post-mortem

- [x] Real incident selected: Gemini HTTP 429 on dev-set request `d12`.
- [x] Summary written.
- [x] Impact written.
- [x] Timeline has commit evidence.
- [x] Detection written.
- [x] Root cause written.
- [x] Fix commit linked.
- [x] Successful rerun linked.
- [x] Follow-ups have owner/status.
- [x] Evidence index created.
- [ ] Production metrics follow-up verified.
- [ ] Alert-history follow-up verified.
- [ ] Structured failure timestamp follow-up verified.

Post-mortem: [`docs/postmortem/2026-12-13-gemini-rpm-limit.md`](../postmortem/2026-12-13-gemini-rpm-limit.md)  
Evidence: [`evidence/pa5/postmortem/incident-evidence.md`](../../evidence/pa5/postmortem/incident-evidence.md)

## 7. Video

- [ ] Final release deployed.
- [ ] `pa5` tag created on deployed commit.
- [ ] One continuous recording made after tag.
- [ ] Duration is under 12 minutes.
- [ ] Public HTTPS URL shown.
- [ ] Required product flow shown.
- [ ] One group agent run shown.
- [ ] Confirmation 1 shown.
- [ ] Confirmation 2 and Save shown.
- [ ] No secrets/passwords/tokens shown.
- [ ] Video uploaded with grader access.
- [ ] URL, duration and timestamp recorded in `PA5.md`.

Evidence: [`video/video-link.md`](../../evidence/pa5/video/video-link.md)  
Script: [`video-walkthrough.md`](video-walkthrough.md)

## 8. Submission documents

- [ ] `PA5.md` completed.
- [ ] `docs/manual-vs-agent.md` completed.
- [ ] Post-mortem link completed.
- [ ] `AI-LOG.md` has PA5 entries.
- [ ] `SELF_ASSESSMENT_REPORT.md` has six criteria.
- [ ] Every claimed score has evidence.
- [ ] Total score is consistent with zip filename.
- [ ] Incomplete work is listed honestly.
- [ ] All `<FILL_...>` placeholders removed from submitted files.

Templates:

- [`templates/PA5.md.template`](templates/PA5.md.template)
- [`templates/manual-vs-agent.md.template`](templates/manual-vs-agent.md.template)
- [`templates/postmortem.md.template`](templates/postmortem.md.template)
- [`templates/SELF_ASSESSMENT_REPORT.md.template`](templates/SELF_ASSESSMENT_REPORT.md.template)

## 9. Final release and packaging

- [ ] `make check` passed locally or CI result is recorded.
- [ ] Frontend build passed.
- [ ] Final PR merged to `main`.
- [ ] Cloud Run serves the exact final commit.
- [ ] Tag `pa5` points to that commit.
- [ ] Tag pushed.
- [ ] Deployment remains online through the marking window.
- [ ] Zip includes `.git`.
- [ ] Zip includes `ACCESS.md` only in the package, not Git history.
- [ ] Zip excludes `.env` and secrets.
- [ ] Zip filename uses ascending student IDs and total score.

Final package:

```text
<FILL_STUDENT_ID_1>-<FILL_STUDENT_ID_2>-<FILL_STUDENT_ID_3>_<FILL_TOTAL>.zip
```

## Final sign-off

- Team member 1: `<FILL_NAME_AND_DATE>`
- Team member 2: `<FILL_NAME_AND_DATE>`
- Team member 3: `<FILL_NAME_AND_DATE>`
- Final reviewer: `<FILL_NAME_AND_DATE>`
- Remaining known risks: `<FILL_HONEST_RISKS>`
