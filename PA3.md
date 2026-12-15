# PA#3 — AI Travel Planner

## 1. Deployment

- **Application URL:** https://ai-travel-planner-811732902604.asia-southeast1.run.app
- **Deployment platform:** Google Cloud Run
- **Region:** `asia-southeast1`
- **Database:** Supabase

The deployment is intended to remain available for evaluation. The application uses authenticated accounts and group membership to control access to trip drafts and saved schedules.

## 2. Demo accounts

The following public demo accounts are provided for evaluation. They contain no real personal data.

| Username | Password | Role / purpose |
|---|---|---|
| `demo-linh` | `demo-password-linh-01` | Group creator / trip planner |
| `demo-minh` | `demo-password-minh-02` | Group member with a lower personal spending cap |
| `demo-an` | `demo-password-an-03` | Group member with a higher personal spending cap |
| `demo-khoa` | `demo-password-khoa-04` | Optional group member / unset personal cap |

Use these accounts to test the group flow and the different per-person spending limits.

## 3. Dataset

The application uses the product owners' dataset exported under:

```text
data/atp-data-export/
```

The dataset documentation identifies the export as containing **150 places** and **602 menu items**, checked on **24 November 2026**. The relevant files are:

- `places.json`
- `menu_items.json`
- `travel_time_matrix.json`
- `weather.json`
- `README.md`

The evaluation CLI reads frozen weather data from the supplied data directory. It does not fetch live weather during an evaluation run.

## 4. Agent and model

- **Model:** `gemini-3.5-flash-lite`
- **Agent interface:** command-line evaluation runner
- **Tool access:** the model interacts with application data through the agent's seven tools.
- **Limits:** the agent runner enforces bounded tool usage and execution limits. The implementation includes offline tests for the three limits.

The backend validates the final schedule against trusted inputs before it can be saved. The validation includes place/item existence, opening hours, motorbike travel-time constraints, spending caps, and the outdoor-weather rule described in the assignment.

## 5. Reproducing the committed evaluation run

Run the agent CLI from the repository root:

```bash
cd api && go run ./cmd/agent-eval \
  --data ../data/atp-data-export \
  --requests ../data/travel-eval/dev-set/requests.jsonl \
  --plans ../runs/dev/plans.jsonl \
  --tools ../runs/dev/tool-log.jsonl
```

If needed for a free-tier model rate limit, the README also documents the optional delay flag:

```bash
--delay 4s
```

Then run the evaluation script from the repository root:

```bash
node data/travel-eval/eval.mjs --data data/atp-data-export \
  --requests data/travel-eval/dev-set/requests.jsonl \
  --plans runs/dev/plans.jsonl --tools runs/dev/tool-log.jsonl
```

The committed run artifacts are stored in:

```text
runs/dev/plans.jsonl
runs/dev/tool-log.jsonl
runs/dev/report.json
runs/dev/report.txt
```

## 6. Committed evaluation result

The committed `gemini-3.5-flash-lite` development-set run contains 12 requests and 12 generated plans.

| Metric | Result | Evaluation threshold / interpretation |
|---|---:|---|
| Requests / plans | 12 / 12 | All development requests produced plans |
| Budget violations | 0 | Required: 0 |
| Schedule violations | 0 | Required: 0 |
| Tool structure | 120 / 120 (100%) | Required: at least 80% |
| p90 runtime | 6.75 seconds | Required: below 60 seconds |
| Slowest request | 7.8 seconds | — |
| Maximum tool calls | 11 | Required: no more than 12 |
| Overall result | **PASS** | Meets the reported evaluator thresholds |

The evaluator checks the generated plans against its defined constraints. This result does not, by itself, measure subjective itinerary quality or prove the two user-confirmation steps; those need to be demonstrated through the application flow.

## 7. Demonstration video

**Video link:** [TODO — insert your demonstration video link]

The demonstration should show the user-facing flow, including group participation, the first confirmation of candidate places, schedule review and editing, and the final Save action. It should also show that an unfinished draft is not visible to another group member before it is saved.

---

## Notes

- Do not put real personal information or private credentials in this document.
- The demo credentials above are public evaluation credentials documented by the project.
- Keep the deployment available through the next assignment's evaluation period, as required by the course instructions.
