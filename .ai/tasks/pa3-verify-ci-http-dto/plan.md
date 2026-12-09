# PA3: CI, TypeScript DTOs, two-account HTTP

Branch: `feat/pa3-verify-ci-http-dto`. Do not edit PA2 contracts or generated `api.gen.go`. Human-requested PR.

## T1 — Branch
- Objective: work off `main` on `feat/pa3-verify-ci-http-dto`.
- Acceptance: branch exists, tree otherwise clean before extra files.
- Model: Haiku/local.

## T2 — TypeScript DTO compile
- Objective: compile `docs/integration/pa3-v1/types.ts` with `tsc --strict --noEmit`.
- Files: `docs/integration/pa3-v1/tsconfig.json` (minimal).
- Acceptance: `npx` tsc exits 0. No new runtime deps in Go.
- Model: Sonnet.

## T3 — Two-account HTTP (no runner)
- Objective: one test: login → create group → invite/join → draft → confirm → valid schedule → Save; bob sees plan after Save.
- Files: `api/internal/server/two_account_flow_test.go`. Skip without `DATABASE_TEST_URL`.
- Dependencies: existing groupstore + drafts wiring.
- Acceptance: test passes when DSN set; skipped in CI without DB.
- Model: Sonnet.

## T4 — `make check` (incl. race) and PR
- Objective: lint, fmt, vet, race tests, contract; open PR.
- Acceptance: local `make check` recorded; PR opened.
- Model: Sonnet.
