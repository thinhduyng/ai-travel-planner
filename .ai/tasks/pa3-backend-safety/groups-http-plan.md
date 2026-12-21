# Group and invitation HTTP slice

Scope: authenticated group create/read, group cap, self-only personal cap, single-use invite create/redeem. Reuse groupstore; no dependency or PA2 contract change. Fixed invitation lifetime 24 hours, token plus relative POST redemption path; frontend decides its share-page URL. Any member may update total cap, matching existing repository policy. Group creator is the sole initial member. Zero cap is valid; omitted/null cap is invalid. Personal cap clearing is outside this slice.

1. **Complete:** add offline handler tests for sessions, Origin, strict bounded JSON, missing/negative cap, forged actor/member fields and error envelope; the tests were observed failing before implementation.
2. **Complete:** implement `grouphttp.Handler` with concrete `groupstore.Store` and `Register(mux, auth)`. Responses: group `{id,total_cap_vnd,members:[{member_id,cap_vnd:null|integer}]}`, sorted member IDs; cap writes 204. Creation 201. Invitation 201 `{token,expires_at,redeem_path}`; join 200 `{group_id}`. Invalid/expired/replayed invite 400, unauthorized 401/403, missing group 404; safe 500. No raw database errors/token logging.
3. **Complete:** wire `server.Options.Groups` and the startup repository. Routes: `POST /v1/groups`; `GET /v1/groups/{group_id}`; `PUT /v1/groups/{group_id}/cap`; `PUT /v1/groups/{group_id}/members/{member_id}/cap`; `POST /v1/groups/{group_id}/invites`; `POST /v1/group-invites/{token}/join`.
4. **Complete:** live PostgreSQL HTTP tests in an isolated schema cover group creation, joining a second account, outsider and cross-member denial, zero/unset caps, CSRF, malformed input, expiry/replay, one winner for concurrent redemption, and token rollback after failed membership insertion.
5. **Complete:** update the integration snapshot, TypeScript DTOs and handoff; record the work in `AI-LOG.md`; run targeted/full tests. A prior `make check` pass was recorded; the latest review passed the non-race suite, lint, format and vet, but race execution failed with Windows ThreadSanitizer allocation error 87. Do not commit or push unless requested.

## Status
Implemented and wired. OpenAPI/DTO checks and deployment verification are still outstanding; see `plan.md` for current PA3 status.
