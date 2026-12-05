# Group Foundation Plan

Goal: establish a small, testable group and personal-cap domain foundation without claiming a complete group or Save feature.

## Task 1: Group domain
- Objective: represent groups, their total cap and members' individual caps, enforcing that only a member may change their own cap.
- Inputs: trusted actor identity, group and member identifiers, nonnegative VND caps.
- Outputs: standalone in-memory group domain operations; no exposed HTTP identity or persistence.
- Files: `api/internal/groups/`.
- Dependencies: none; preserve existing itinerary contract and uncommitted changes.
- Acceptance: tests cover membership, cross-member denial, invalid caps and group isolation; no evaluator spending semantics are assumed.
- Suggested model: Sonnet.

## Task 2: Review and verification
- Objective: review domain correctness and run project checks.
- Inputs: Task 1 changes and PA3 rubric.
- Outputs: addressed important findings, test results and AI log entry.
- Files: Task 1 files and `AI-LOG.md`.
- Dependencies: Task 1.
- Acceptance: `make check` passes or blockers are reported; no generated code or contracts modified.
- Suggested model: Sonnet.

## Status
- Task 1: implemented; personal caps distinguish unset from zero. Any member may update the group total provisionally; no HTTP routes expose this policy.
- Task 2: independent review found no concrete defects. Verification results are recorded in `AI-LOG.md`.

## Deferred
Authenticated sessions, durable storage, invite links, HTTP routes, complete Save validation, weather and evaluator-compatible spending require further work. Never expose an untrusted actor ID as authenticated identity.
