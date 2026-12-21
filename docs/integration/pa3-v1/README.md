# PA3 backend integration boundary v1

Status: implemented-route snapshot for parallel integration, not a lecturer contract. The profile routes are operational when backend auth is configured; agent routes are wired but return 503 until the teammate-owned runner is injected. This does not replace or modify `docs/contract/` or PA2 `POST /v1/itineraries`.

Artifacts: [OpenAPI](openapi.yaml), [TypeScript DTOs](types.ts), [lifecycle fixtures](fixtures.json), [parallel handoff](handoff.md). Version `pa3-integration-v1` identifies these artifacts; it is not a URL prefix or HTTP header. Coordinate additive/breaking changes with both owners and update fixtures/tests together.

## Browser transport

Use a same-origin HTTPS proxy for web and `/v1`. Send JSON with `Content-Type: application/json` and `credentials: 'same-origin'` (the fetch default). Session cookies are HttpOnly, Secure, SameSite=Strict, Path `/`; JavaScript must not read/store a session token. Login and all writes require the exact configured `Origin`. Do not set Origin in browser code: the browser supplies it. Cross-origin development/CORS is not implemented; proxy API requests rather than weakening cookies.

Login `POST /v1/sessions` takes `{id,password}` and returns **204 with no JSON body**. Logout `POST /v1/sessions/logout` also returns 204. A restart clears sessions. `GET /v1/me` returns the session-derived account ID and persisted interests; `PUT /v1/me/profile` replaces interests for that actor. Never trust an identity in request data. Render 401 as sign-in required; 403 as denied. A write with missing/wrong Origin can return 403 before authentication.

Interests are trimmed, nonempty, unique case-insensitively, limited to 10 values and 30 Unicode characters per value. Send `{"interests":[]}` to clear them; missing/null arrays and unknown request fields are invalid.

## Implemented groups and invitations

| Method / path | Request | Response |
|---|---|---|
| `POST /v1/groups` | `{"total_cap_vnd":4000000}` | 201 Group; session actor is sole initial member |
| `GET /v1/groups/{group_id}` | None | 200 Group; members only |
| `PUT /v1/groups/{group_id}/cap` | `{"total_cap_vnd":4000000}` | 204; any member may update total cap |
| `PUT /v1/groups/{group_id}/members/{member_id}/cap` | `{"cap_vnd":1000000}` | 204; session actor must equal member_id |
| `POST /v1/groups/{group_id}/invites` | No body | 201 `{token,expires_at,redeem_path}`; members only |
| `POST /v1/group-invites/{token}/join` | No body | 200 `{"group_id":"..."}` |

Group response is `{id,total_cap_vnd,members:[{member_id,cap_vnd}]}`, sorted by member_id. New members have null personal cap, distinct from zero. Missing/null/negative cap inputs return 400; clearing a personal cap is not implemented. Bodies are bounded to 4 KiB and unknown fields rejected. Refetch Group after cap writes (204 has no JSON). Group creation does not accept an actor or initial membership list.

Invitations expire after 24 hours and are single-use, including when redeemed by an existing member. Invalid/expired/replayed invitations return 400. Only a token hash is stored; token responses use Cache-Control no-store. `redeem_path` is an API POST path, not a browser page or GET-to-join link: the UI owns its share page, requires login and explicit join, and must not send tokens to a model or analytics. Avoid logging token-bearing paths in reverse-proxy access logs. Concurrent redemption has one winner; a failed membership insertion does not consume the token.

## Implemented workflow

1. Generate a private candidate draft with `POST /v1/groups/{group_id}/agent/candidates` and `{trip:{dates,daily_start,daily_end,start_place_id}}`, or use the existing manual route `POST /v1/groups/{group_id}/drafts` with `{candidate_place_ids:[...]}`. The agent route requires group membership and returns a `Draft` with version 1 and `candidates_pending`; it accepts only 8–12 trusted eligible candidates from the runner.
2. Display candidates. `POST /v1/drafts/{id}/candidates/confirm` takes `{version,pinned_place_ids,removed_place_ids}`. IDs must belong to the draft candidates, cannot be duplicated or in both lists. Returns version 2, `schedule_pending`.
3. Only after successful confirmation, call `POST /v1/drafts/{id}/agent/schedule` with `{version,trip}`. It accepts only the owner and current `schedule_pending` version, requires every generated stop to match the requested dates and Vietnam-local daily hours, maps opaque participant aliases back to server IDs, and updates the draft to `review` with server-computed validation. This route never calls Save. The teammate-owned real runner is not present in this repository yet, so the endpoint returns 503 until one is injected. For manual schedule edits, `PUT /v1/drafts/{id}/schedule` takes `{version,stops}`. Invalid schedules remain private and may return 200 with violations.
4. User reviews/edits. Each PUT uses the last returned version and increments it, including invalid edits. Save only on an explicit user action: `POST /v1/drafts/{id}/save` with `{version}`. 200 returns `Plan`; 422 returns named violations and publishes nothing. Save uses the stored schedule, not a schedule in the Save request.
5. A published plan is available at `GET /v1/groups/{group_id}/plans/{plan_id}` to current members. Currently `plan_id == draft_id`; use the returned `Plan.id`, not that implementation detail. Repeated same-version Save returns the same Plan; Save does not increment the version. Saved drafts cannot be edited.

GET `/v1/drafts/{id}` remains owner-only even after Save; use the group-plan route for shared reads. Before Save, group-plan GET returns 404. There is no plan-list endpoint. 409 means stale version, wrong lifecycle or a transaction conflict: refetch the owner draft and ask the user to reconcile; do not blindly retry an edit or auto-Save. A duplicate Save of a published version returns its original validation snapshot, not a new weather/cap assessment.

## Data and validation

- Stop timestamps are RFC3339 with offsets; use Vietnam `+07:00` or UTC. Opening hours are evaluated in Vietnam time. No client prices or totals are accepted. JSON unknown request fields/trailing values are rejected. Maximum draft request body: 256 KiB; maximum stops: 100. Quantities are positive integer int64 values. Keep timestamps, versions and money within JavaScript-safe ranges; the wire uses Go int64 integers and does not enforce the JavaScript safe-integer maximum.
- All current group members participate at each stop: every member needs a selected item; paid-admission places require a selected catalog item of kind `ticket` for each member. Do not add the displayed ticket price again. Invalid item/place relationships and unknown members fail validation. The current backend does not support a participant subset or ticket eligibility by age/residency.
- Each member's cost must fit the lowest **set personal cap**; group total must fit its separate group cap. Unset personal cap is unlimited; zero is set. Do not reuse `spending.Result.GroupExceeded` as the final cap verdict: its earlier provisional semantics differ. Use `planvalidation.Service.Validate`.
- Draft Result before any schedule PUT is currently `{member_vnd:null,total_vnd:0,violations:null}`. After a normal validation run, `member_vnd` is an object and `violations` an array. The DTOs deliberately model both; normalize null to empty in the UI. Error `details` is always an array.
- Violation: `{rule,stop_index,member_id?}`. Stop index is zero-based, `-1` means plan-wide. Rule values currently include `schema`, `place`, `opening_hours`, `travel_data`, `travel`, `spending`, `price_data`, `member_selection`, `admission`, `personal_cap`, `group_cap`, `forecast`, `rain`, `weather_data`, `pinned`, `removed`. UI must tolerate new rules and show a safe generic label; there is no per-violation message on the wire.
- Weather is trusted server data. Outdoor/mixed stops require coverage inside the seven-day forecast window. Missing/unavailable required forecasts reject Save. Outside that window the current rain rule does not assert future safety. Forecast requests send only public catalog coordinates to Open-Meteo. Final Save validation also bounds visits to 24h and their starts to now through one year ahead.

## Errors and route availability

Known session/draft error envelope: `{"error":{"code":"...","message":"...","details":[]}}`. Draft codes: `invalid_request` (400), `unauthorized` (401), `forbidden` (403), `not_found` (404), `conflict` (409), `validation_failed` (422), `internal_error` (500). Place routes use uppercase codes. Never branch on message text. Unknown paths/methods can use Go router plaintext 404/405; error parsing must tolerate non-JSON responses. Session/draft routes are absent if backend auth configuration is disabled, not a promise that every 404 means a missing draft.

Public search is unchanged: GET `/v1/places` returns `{places:[...]}` and GET `/v1/places/{id}` returns `{place,menu}`. Optional search filters: `category`, `district`, `price_level` (1–4), paired `weekday` (`mon`–`sun`) and `time` (`HH:MM` Vietnam time). Details may include places unsuitable for agent candidates; the agent must exclude missing ticket price, hours or menu. Catalog models remain defined in `api/internal/places/catalog.go`; this snapshot schema covers session/draft integration only.
