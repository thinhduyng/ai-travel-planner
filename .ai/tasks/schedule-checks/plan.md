# Incremental Schedule Checks Plan

Goal: add deterministic, standalone checks for place/item existence, full opening hours and directed travel gaps, without claiming a complete PA3 validator.

Constraints: preserve existing contracts and data; no model-derived prices or client trust; no new dependencies. Budget semantics depend on unpublished travel-eval; weather and Save integration remain separate work. Invalid or unavailable trusted matrix entries must not yield a valid result.

## Task 1: Schedule checks
- Objective: validate each ordered stop's place, selected items, full opening interval and travel gap from the preceding stop.
- Inputs: trusted places.Catalog, directed TravelMatrix and structured stop IDs/timestamps/item IDs.
- Outputs: structured violations identifying the failed rule and stop; no HTTP or persistence integration.
- Files: api/internal/places/validator.go and tests or a focused new internal package, as appropriate.
- Dependencies: committed place catalog and validator foundations.
- Acceptance: tests cover invented place, nonexistent and wrong-place item, closed/overnight intervals, exact/short travel gaps, overlapping stops, directed travel and missing matrix data; invalid inputs never pass silently.
- Suggested model: Sonnet.

## Task 2: Review and verification
- Objective: verify implementation and record results honestly.
- Inputs: Task 1 changes, PA3 brief and rubric.
- Outputs: independent review, resolved important issues, AI-LOG entry and actual test results.
- Files: Task 1 files and AI-LOG.md.
- Dependencies: Task 1.
- Acceptance: make check passes, or blockers are explicitly reported; no generated code or contracts modified; no commit unless asked.
- Suggested model: Sonnet.
