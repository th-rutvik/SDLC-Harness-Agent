---
name: estimation
description: How to estimate tickets in story points (Fibonacci 1-2-3-5-8), record actual effort, and calibrate capacity from velocity. Use in backlog, planning and retro.
user-invocable: false
metadata:
  category: process
---

# Estimation

**When to use:** to size new tickets, and in retro to compare estimates with actuals.

## Scale (relative effort, risk included)

| Points | Typical work                                                                |
| ------ | --------------------------------------------------------------------------- |
| 1      | Config change; small UI text; one simple field                              |
| 2      | One CRUD endpoint with tests; one simple form                               |
| 3      | An endpoint with business rules and auth; a page with 3–4 states            |
| 5      | A cross-cutting feature in one layer; an integration with an external API   |
| 8      | **Too big: split it.** Only allowed for a spike's outcome, before splitting |

## Rules

- Estimate relative to a reference ticket from the same project. Record that reference in `ROADMAP.md`.
- Add one point for any of these: a new library, an unclear contract, a migration on existing data, or a security-critical path.
- After merge, record `actualEffort` in points-equivalent: the agent's turns and time, normalized against the reference ticket.
- **Velocity:** the points finished per sprint, using only tickets that are done and passed QA.
- **Capacity calibration** (after Sprint 1): `next capacity = round(average of the last 3 velocities)`, never more than ±25% per sprint.

**Good:** "FE-021 checkout page: 3. Same shape as FE-010 (3), plus a discount state."

**Bad:** estimating in hours, or giving every ticket a 3 "to be safe". That hides risk, and velocity becomes meaningless.
