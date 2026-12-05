# Parallel integration handoff — pa3-integration-v1

## Ownership and safe parallel work

Backend owner: auth, group/invitation APIs, profile lookup, durable drafts, Save and validation. Teammate: new agent package, model adapter, seven tools, UI, CLI/evaluation. Do not repurpose PA2 planner.Planner or POST /v1/itineraries. Coordinate changes to server.go, main.go, go.mod, README and AI-LOG; do not add a second mux or unprotected draft routes.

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

The runner may create candidate drafts and update confirmed schedules using the store, but MUST NOT call Save. Only the explicit UI Save action publishes. The server currently constructs services in cmd/server/backend.go; wiring an agent handler with those dependencies is a coordinated backend change, not an existing public injection API.

## Seven-tool reuse map

| Tool | Reuse / boundary |
|---|---|
| get_profile | Authorized groupstore.Get supplies membership/caps. Interests/profile persistence is not implemented; do not fabricate it. |
| search_places | Catalog.Search / Candidates with the existing places.Filter. Exclude missing trusted hours, ticket prices and menus for agent proposals. |
| get_menu | Public detail route or existing catalog lookup; never accept model prices as authoritative. |
| get_travel_time | places.TravelMatrix.Lookup uses directed from/to IDs; missing edge is not zero. |
| get_weather | Trusted weather.Fetch for deployment; inject fixed weather for offline CLI/tests. Do not let model provide forecast truth. |
| compute_cost | spending.Calculate computes trusted item costs; its provisional cap flags are NOT final validator policy. Use planvalidation.Service.Validate for final cap verdicts. |
| validate_plan | Same Service.Validate as Save, with server-loaded group, forecast, pins/removals. |

The runner owns request schema, candidate generation, warnings, tool logs and limits (2 repair rounds, 12 tool calls, 90 seconds). Draft storage currently does NOT persist run counters or enforce these limits. Do not reset counters at confirmation. The 90-second human-pause interpretation remains unresolved; document it rather than claiming compliance. There is no implemented agent-generation HTTP endpoint in this snapshot. Agree its route and request schema separately before wiring; meanwhile implement the runner with dependency injection and offline fixtures.

## Missing backend endpoints — do not assume available

Group creation/read, cap updates, invitations/join, session profile `/me`, list groups/plans and provisioning are not exposed by this snapshot. Account/group repositories exist and test setup provisions directly. Backend owner supplies these separately; UI can use explicit fixture group/member IDs in development mocks, never as authenticated authorization. No cross-origin/CORS support, public registration, persisted user interests or participant subset exists.

## Integration acceptance

- UI mock uses fixtures for create -> confirm -> review -> Save; no auto-Save after generation.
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
