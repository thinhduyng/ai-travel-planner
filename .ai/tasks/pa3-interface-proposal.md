# PA3 integration interface proposal

**Status: draft for both members to review; not implemented or stable.** This is a proposed interface, not a change to the PA2 contract. Authentication, storage and exact schemas require joint agreement before implementation. All routes below are under `/v1`.

## Security and common rules

- Requests use an authenticated server-side session. The server derives the actor from that session and checks group membership. Client-provided IDs identify resources, not the authenticated actor; models cannot choose actor or group identity.
- Errors use `{"error":{"code":"...","message":"...","details":[]}}`; details is always an array. Use `401` for no valid session, `403` for an authenticated but unauthorized actor, `404` for unknown resources, `409` for invalid state/conflict and `422` for invalid schedule data. Exact validation details need fixtures.
- Amounts are integer VND; timestamps are RFC 3339 with explicit offsets. Prices and totals are calculated from trusted data, never model or client price values.
- Before Save, only the draft owner can access a draft, including via direct requests. Saved plans are accessible only to members of their group. Save requires a session, membership, review state, and fresh backend validation of the submitted version.

## Proposed HTTP flow

| Method and path | Input | Successful result |
|---|---|---|
| `POST /sessions` | Credentials; mechanism to be agreed | Establish secure session; no credential in response |
| `POST /groups` | `{"total_cap_vnd":4000000}` | `201` with group ID |
| `POST /groups/{group_id}/invites` | None | Invite link/token for a group member to share |
| `POST /group-invites/{token}/join` | None | Authenticated actor becomes a member |
| `PUT /groups/{group_id}/members/{member_id}/cap` | `{"cap_vnd":1000000}` | Updated own cap; reject other members' changes |
| `POST /groups/{group_id}/drafts` | Trip request: dates, daily hours, start point and interests | `201` with owner-only draft ID |
| `GET /drafts/{draft_id}` | None | Owner-only state and current proposal or schedule |
| `POST /drafts/{draft_id}/candidates/confirm` | `{"pinned_place_ids":["p001"],"removed_place_ids":["p002"]}` | Confirmed candidate selection; schedule generation may begin |
| `PUT /drafts/{draft_id}/schedule` | Version and edited stops; format below | Updated private review draft with backend-calculated spending and violations |
| `POST /drafts/{draft_id}/save` | `{"version":3}` | Revalidate atomically and publish; repeated identical Save returns same saved plan |
| `GET /groups/{group_id}/plans/{plan_id}` | None | Saved plan for group members only |

The exact triggering and asynchronous behavior for candidate and schedule generation is undecided; no route above implies generation completed synchronously. The existing `GET /v1/places` and `GET /v1/places/{id}` remain unchanged.

## Illustrative schedule exchange

Illustration only: member IDs here identify who selected each item, and must be checked against group membership. Quantity applies to the selected item; costs are computed server-side.

```json
{
  "version": 2,
  "stops": [
    {
      "place_id": "p001",
      "start": "2026-12-12T09:00:00+07:00",
      "end": "2026-12-12T10:30:00+07:00",
      "selections": [{"member_id": "member-1", "item_id": "item-1", "quantity": 1}]
    }
  ]
}
```

The response must include the new version, per-member spending, group total and violations. Violation details must identify the rule and applicable stop/member without disclosing provider errors. Pin conflicts, invalid or unknown IDs, missing prices and unavailable forecast must never silently produce a valid saved plan.

## Internal integration boundary

- The agent receives a trusted context containing actor and authorized group from the application layer, not tool arguments. The adapter validates every tool argument and forwards `compute_cost` and `validate_plan` to the same deterministic services used at Save.
- The backend provides typed schedule, trusted catalog/matrix, budget and weather inputs; it returns computed totals and rule violations. The agent owns proposal/schedule generation and actual tool-call logging. Exact Go signatures are intentionally pending joint agreement on types and package ownership.
- The draft lifecycle is `candidates_pending` → `schedule_pending` → `review` → `saved`. Candidate confirmation is mandatory before schedule generation; Save checks current state, membership, version, pins/removals and validation in one atomic operation.
- Both sides agree how the 90-second limit applies across human confirmation pauses; the rubric specifies 90 seconds for the whole flow but does not explicitly exempt waiting time. Do not present a paused timer as compliant without verifying the interpretation.

## Joint acceptance fixtures

1. A second account and unauthenticated client cannot read or save another actor's draft; a non-member cannot access a saved group plan.
2. A member can update only their own cap; unset and zero remain distinct.
3. Schedule generation before candidate confirmation is refused; a pinned place survives and a removed place never appears, or an explicit conflict is returned.
4. Invalid edited schedules are refused at Save with named rule details; the same valid version saved twice creates one shared plan; concurrent saves and edits cannot publish stale or invalid data.
5. Tool calls use authenticated actor/group context; client/model-supplied prices or user identity cannot override trusted inputs.

## Decisions still needed

- Session credential method and secure deployment/persistence, including invite expiry and replay policy.
- Individual-trip representation in addition to group plans, precise spend allocation and unset-cap behavior.
- Candidate generation routes, asynchronous status, 90-second timing across human pauses, versioning and concurrent edit/Save semantics.
- API paths, final field names, status codes, output schema and fixture version; each change requires coordination and matching tests.
