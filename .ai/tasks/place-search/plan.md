# Shared Place Search Implementation Plan

> Execution: use the orchestrate workflow; work task-by-task with tests and review. The human makes commits.

**Goal:** Expose search over the existing shared place and menu JSON files without changing the existing itinerary contract.

**Architecture:** Load the export at server startup into a Go in-memory catalog. A standard-library HTTP handler uses the same search and eligibility logic intended for the future `search_places` tool. Keep the current fake planner and itinerary endpoint unchanged.

**Tech stack:** Go, net/http, encoding/json, existing Makefile checks.

**Spec:** Approved scope in conversation; `data/atp-data-export/README.md`; `docs/pa3/pa_3_rubric_llm_prototype_23ktpm1.md` criterion 1.

## Global constraints

- Do not modify published JSON, existing contracts, generated API code, or unrelated untracked files.
- Use no new dependency without asking; no commits or pushes.
- Free admission (ticket price 0) is valid; missing price is not.
- Opening intervals are Vietnam local time, including intervals ending after 24:00 and intervals on the previous weekday that extend into the queried day.
- Prices are menu-item prices; do not add ticket price to menu totals.
- Run `make check` and record actual results in AI-LOG.md.

## Review focus

- Overnight opening on Sunday must work early Monday; cover weekday rollover.
- Split periods and a closed weekday must not be treated as continuously open.
- Missing ticket price differs from a zero ticket price; test both.
- Malformed JSON and missing files must fail loading rather than start with an empty catalog.
- Invalid query time, weekday, or price level must return a contract-shaped 400, not panic or silently ignore input.

## Task 1: Baseline and data catalog

**Objective:** Load places and menus, validate their essential format, and provide eligibility checks.
**Inputs:** `data/atp-data-export/places.json`, `menu_items.json`, export README.
**Files:** create `api/internal/places/catalog.go`, `api/internal/places/catalog_test.go`; inspect current tests and server entrypoint.
**Dependencies:** none. **Suggested model:** Sonnet.
**Interfaces:** `Load(dir string) (*Catalog, error)`; catalog stores typed places and associated menu items. Preserve all place fields needed for details. Missing `ticket_price_vnd` must remain distinguishable from zero.

- [ ] Run `make check` as baseline and record output.
- [ ] Write fixture-driven tests for successful load, missing files, malformed JSON, unknown menu references, missing versus zero ticket price, and missing hours/menu eligibility.
- [ ] Run tests to confirm failure before implementation.
- [ ] Implement loader and candidate eligibility; do not require 3 menu items because export README permits a single item.
- [ ] Run package tests; confirm all pass.

## Task 2: Search and opening hours

**Objective:** Search the catalog accurately without changing published records.
**Inputs:** Catalog from task 1; weekday/time and optional category, district, and price-level filters.
**Files:** create `api/internal/places/search.go`, `api/internal/places/search_test.go`.
**Dependencies:** task 1. **Suggested model:** Sonnet.
**Interfaces:** `Catalog.Search(filter Filter) []Place` with `Filter` representing optional category, district, price level, and paired weekday/time; `Catalog.Candidates(filter Filter) []Place` applies eligibility in addition to search. An HTTP adapter validates input before calling these methods.

- [ ] Write tests for combined filters, no matches, split periods, empty days, opening/closing boundaries, 24-hour windows, overnight and Sunday-to-Monday rollover, and eligibility filtering.
- [ ] Run tests to confirm failure before implementation.
- [ ] Implement search and interval matching; interpret end times as exclusive and evaluate the previous day's overnight intervals.
- [ ] Run package tests; confirm all pass.

## Task 3: HTTP integration and startup

**Objective:** Make search and place detail/menu available without affecting the existing itinerary contract.
**Inputs:** Catalog/search from tasks 1–2; existing `server.New` and `cmd/server`.
**Files:** create `api/internal/places/handler.go`, `api/internal/places/handler_test.go`; modify `api/internal/server/server.go`, `api/cmd/server/main.go`, `.env.example` if a new environment variable is introduced, and `README.md`.
**Dependencies:** tasks 1–2. **Suggested model:** Sonnet.
**Interfaces:** `GET /v1/places` accepts optional `category`, `district`, `price_level`, and paired `weekday` (`mon`…`sun`) / `time` (`HH:MM`) query parameters; `GET /v1/places/{id}` returns details and associated menu. Keep input errors in the existing `error` shape with non-null details. Wire a catalog through server options; preserve existing callers and default behavior.

- [ ] Write HTTP tests for search, combined filters, detail/menu, unknown ID, invalid and incomplete filter parameters, and no catalog behavior. Test existing endpoints remain unaffected.
- [ ] Run tests to confirm failure before implementation.
- [ ] Implement handlers and wiring. Load data at server startup with a clearly documented path compatible with `make run`; make startup errors explicit. Keep `server.New` usable in existing tests without forcing access to data.
- [ ] Run package and existing contract tests.

## Task 4: Documentation, review and final verification

**Objective:** Leave reproducible evidence and report actual status.
**Inputs:** completed tasks 1–3, data provenance and test results.
**Files:** `README.md`, `AI-LOG.md`, this plan.
**Dependencies:** tasks 1–3. **Suggested model:** Sonnet; independent reviewer for final diff.

- [ ] Document startup data path, search parameters and data version only to the extent verified; do not invent an upstream revision.
- [ ] Review `git diff` and untracked files, ensuring original data is unmodified. Request independent review of implementation.
- [ ] Run `make check`; address failures caused by this work, and report environmental blockers honestly.
- [ ] Append a truthful AI-LOG entry including checks and any corrections, update task status, and provide a concise handoff.
