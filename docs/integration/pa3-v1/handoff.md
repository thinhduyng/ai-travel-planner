# Parallel integration handoff — pa3-integration-v1

## Ownership and safe parallel work

Backend owner: auth, group/invitation APIs, persisted profile/interests, agent HTTP boundary, durable drafts, Save and validation. Teammate: concrete model runner/tool adapter, UI, CLI/evaluation. Do not repurpose PA2 planner.Planner or POST /v1/itineraries. Coordinate changes to server.go, main.go, go.mod, README and AI-LOG; do not add a second mux or unprotected draft routes.

The supplied TypeScript file is a DTO artifact, not a frontend scaffold or fetch client. Copy/import it from the eventual frontend according to that project's conventions. fixtures.json uses synthetic IDs for mock UI work. Never submit those IDs against the real catalog. Do not persist real credentials in fixtures.

## Existing Go services (call directly, no HTTP loopback)

```go
// types: api/internal/planvalidation
// Stop{PlaceID, Start, End, Selections: []Selection{MemberID, ItemID, Quantity}}
// Result{MemberVND, TotalVND, Violations: []Violation{Rule, StopIndex, MemberID}}
service.Validate(ctx, trustedGroup, stops, pinnedIDs, removedIDs)
service.ValidCandidate(placeID)

// repositories: trusted actor argument comes from authhttp.Actor(request.Context())
groupstore.New(db).Get(ctx, groupID, actor) // groups.Group{CapVND, Members map[string]*int64}
drafts.New(db, service) // one shared store configured by backend startup
// Create(ctx,id,groupID,actor,candidates) -> (Draft,error)
// Get(ctx,id,actor) -> (Draft,error)
// Confirm(ctx,id,actor,version,pinned,removed) -> (Draft,error)
// Update(ctx,id,actor,version,stops) -> (Draft,error)
// Save(ctx,id,actor,version) -> (Plan,planvalidation.Result,error)
// GetPlan(ctx,groupID,planID,actor) -> (Plan,error)
```

An agent route must run under `auth.Require`. Derive actor from request context, then authorize group or owner draft via the repository before creating the runner context. Re-authorize when persisting results. Neither actor nor group selected by a model argument is trusted. Do not serialize names, credentials, cookies or real account identifiers into prompts; maintain a server-side mapping to opaque participant aliases where the model needs per-person selection IDs. Translate aliases back before validation and persistence.

The backend exposes `GET /v1/me` and `PUT /v1/me/profile`; interests are stored by the authenticated account ID. The injectable `agenthttp.Runner` boundary is wired to `POST /v1/groups/{group_id}/agent/candidates` and `POST /v1/drafts/{draft_id}/agent/schedule`. The concrete teammate-owned runner is not present yet: server startup passes no runner, so both routes return 503 until one is injected. Candidate generation creates an owner-private draft; schedule generation requires a confirmed current version and only updates the private draft. Neither route calls Save.

The selected model provider is Google Gemini. The teammate-owned runner must implement the provider adapter and the interface below; the existing backend boundary is provider-neutral and does not yet call Gemini. Keep the Gemini API key on the server, never in browser code, source, fixtures or logs. Record the actual model, request data sent to Google, cost per plan and spending cap in the README and AI-LOG once verified. Continue using opaque participant aliases; do not send credentials, names or account IDs to the model. The concrete runner must implement this interface from `api/internal/agenthttp`:

```go
type Runner interface {
    ProposeCandidates(context.Context, CandidateRun, Tools) ([]string, error)
    GenerateSchedule(context.Context, ScheduleRun, Tools) ([]Stop, error)
}
```

`CandidateRun` and `ScheduleRun` contain a validated `TripRequest` and an alias-only group context. Generated stop dates and times must fit the trip request in Vietnam local time (UTC+07:00). `Tools` exposes `GetProfile`, `SearchPlaces`, `GetMenu`, `GetTravelTime`, `GetWeather`, `ComputeCost` and `ValidatePlan`; profile, cost and validation results use aliases, not account IDs. Generated selections identify `participant_alias`; the handler performs the only alias-to-account translation before trusted draft validation and update. The caller must pass the same trip request on both stages because drafts do not persist trip constraints.

The runner may create candidate drafts and update confirmed schedules using the store, but MUST NOT call Save. Only the explicit UI Save action publishes. The server currently constructs services in cmd/server/backend.go; wiring an agent handler with those dependencies is a coordinated backend change, not an existing public injection API.

## Seven-tool reuse map

| Tool | Reuse / boundary |
|---|---|
| get_profile | Authorized groupstore.Get supplies membership/caps; profile storage supplies persisted interests. The tool accepts an opaque participant alias and returns interests only, never the account ID. |
| search_places | Catalog.Search / Candidates with the existing places.Filter. Exclude missing trusted hours, ticket prices and menus for agent proposals. |
| get_menu | Public detail route or existing catalog lookup; never accept model prices as authoritative. |
| get_travel_time | places.TravelMatrix.Lookup uses directed from/to IDs; missing edge is not zero. |
| get_weather | Trusted weather.Fetch for deployment; inject fixed weather for offline CLI/tests. Do not let model provide forecast truth. |
| compute_cost | spending.Calculate computes trusted item costs; its provisional cap flags are NOT final validator policy. Use planvalidation.Service.Validate for final cap verdicts. |
| validate_plan | Same Service.Validate as Save, with server-loaded group, forecast, pins/removals. |

The runner owns candidate/schedule reasoning, warnings, tool logs and limits (2 repair rounds, 12 tool calls, 90 seconds). The HTTP boundary schema is now fixed in OpenAPI and takes a trip request on both generation stages. Draft storage currently does NOT persist run counters or enforce these limits. Do not reset counters at confirmation. The 90-second human-pause interpretation remains unresolved; document it rather than claiming compliance. Implement the concrete runner against `agenthttp.Runner` with dependency injection and offline fixtures.

## Missing backend endpoints — do not assume available

Group creation/read, cap updates, invitations/join, session profile `/me`, and persisted interests are implemented (see README and OpenAPI). List groups/plans remain unavailable. Account repositories exist and test setup provisions directly. UI can retain returned group IDs; do not invent a groups-list endpoint or trust mock IDs for authorization. No cross-origin/CORS support, public registration or participant subset exists. Agent routes are wired but return 503 until the teammate-owned runner is supplied.

## Integration acceptance

- UI mock uses fixtures for create -> confirm -> review -> Save; no auto-Save after generation.
- UI reads the current identity/interests from `/v1/me`; it never infers identity from login input.
- Agent candidate and schedule routes use session-derived authorization and opaque participant aliases; model output never supplies an account ID.
- Real login receives 204; next authenticated request uses browser cookie. Sign out/401 clears private UI state.
- Refetch on 409; 200 schedule response with violations stays private; 422 Save displays rule/stop/member.
- Another member cannot read the draft; can read only the saved Plan.
- After each edit use the returned version; double-click Save produces one Plan.
- Invalid item, missing member/admission, cap breach, removed/pinned conflict and rain failures are visible.
- Agent tools and Save use the same trusted validation service and independently tested runner limits.

## Verification commands (repository root)

```sh
make check
cd api
go test ./internal/drafts ./internal/planvalidation ./internal/integrationcontract
# Enable isolated database lifecycle tests only with a development DATABASE_TEST_URL:
go test ./internal/drafts -run 'TestHTTPPostgresDraftLifecycle|TestPostgresRejectsInvalidEditedSchedule' -count=1 -v
```

Normal tests do not contact a model or forecast provider. Live database tests skip without DATABASE_TEST_URL. This integration snapshot is not generated into api.gen.go and is not a lecturer evaluator contract.
