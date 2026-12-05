# Group and invitation HTTP slice

Scope: authenticated group create/read, group cap, self-only personal cap, single-use invite create/redeem. Reuse groupstore; no dependency or PA2 contract change. Fixed invitation lifetime 24 hours, token plus relative POST redemption path; frontend decides its share-page URL. Any member may update total cap, matching existing repository policy. Group creator is the sole initial member. Zero cap is valid; omitted/null cap is invalid. Personal cap clearing is outside this slice.

1. Add offline handler tests for sessions, Origin, strict bounded JSON, missing/negative cap, forged actor/member fields and error envelope; observe failure before implementation.
2. Implement grouphttp.Handler with concrete groupstore.Store and Register(mux,auth). Responses: group {id,total_cap_vnd,members:[{member_id,cap_vnd:null|integer}]}, sorted member IDs; cap writes 204. Creation 201. Invitation 201 {token,expires_at,redeem_path}; join 200 {group_id}. Invalid/expired/replayed invite 400, unauthorized 401/403, missing group 404; safe 500. No raw database errors/token logging.
3. Wire server.Options.Groups and startup repository; test through server wiring. Routes: POST /v1/groups; GET /v1/groups/{group_id}; PUT /v1/groups/{group_id}/cap; PUT /v1/groups/{group_id}/members/{member_id}/cap; POST /v1/groups/{group_id}/invites; POST /v1/group-invites/{token}/join.
4. Live PostgreSQL HTTP tests in isolated schema: create, invite second account, deny outsiders and cross-member caps, zero/unset, CSRF, malformed input, expiry/replay, concurrent redemption one winner, failed membership insertion leaves token redeemable.
5. Update integration snapshot, TypeScript and handoff; AI-LOG; targeted/full tests and make check. Do not commit or push unless requested.
