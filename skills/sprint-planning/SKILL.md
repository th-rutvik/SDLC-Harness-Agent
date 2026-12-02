---
name: sprint-planning
description: How to build the roadmap and plan each sprint — Sprint 0 foundation, priority × dependency ordering, capacity, sprint goals and vertical slices. Use in roadmap, planning and re-planning.
user-invocable: false
metadata:
  category: process
---

# Sprint planning

**When to use:** to write `ROADMAP.md` (BACKLOG → G4), to write `sprint-N/plan.md`, and to re-plan after a CR.

## Algorithm

1. **Sprint 0 (Foundation):**
   - repo(s), tooling, lint, format and typecheck, CI, Docker and compose
   - database and migrations, auth skeleton
   - design tokens and base layout
   - logging, health checks, error tracking, OpenTelemetry hooks
   - preview environment
2. **Topologically sort** the remaining tickets by `dependsOn`. If the graph has a cycle, stop and report it.
3. **Order** each layer of the sort by priority (P0 > P1 > P2), then by how many tickets each one unblocks.
4. **Fill sprints up to capacity** (from `.forge/config.json`, default 20). Keep each story's DB, BE and FE tickets in the same sprint, so it ships as a **vertical slice**.
5. **Write a sprint goal** in one sentence about what can be demoed. "A shopper can browse products and add them to the cart."
6. **Review risks:** the top 3 per sprint (new tech, external integration, migration).

## `ROADMAP.md` contents

- A table of sprint, goal, tickets, points and requirements covered
- A Mermaid `gantt` with one bar per sprint and a milestone at each gate
- Requirements no ticket covers (this must be empty for every Must)
- Risk review

## Re-planning after a CR

Rebuild the plan, then add a **before/after diff**: tickets added, moved or removed, and the change in end date.

**Bad:** Sprint 1 = every backend ticket, Sprint 2 = every frontend ticket. There is nothing to demo, and integration problems show up late.
