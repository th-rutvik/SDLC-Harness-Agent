---
description: Show requirements traceability — requirement → tickets → PRs → tests → QA result → demo — for one requirement or all, with coverage gaps highlighted.
argument-hint: '[FR-id]'
---

# /forge:trace

Arguments: `$ARGUMENTS`

**Read only.** Read `.forge/TRACEABILITY.json`. If it is missing or out of date, rebuild the view from the tickets (`linkedRequirements`, `prUrl`), `sprint-*/test-plan.md` and `sprint-*/qa-report.md`.

- **One FR:** show its chain as a tree: tickets, then PRs, then test IDs with pass or fail, then the demo sprint.
- **All:** show a matrix of requirement, priority, tickets, tests, status and demo. Flag:
  - requirements with no ticket
  - acceptance criteria with no test
  - **Must requirements without a passing test, which block release**
