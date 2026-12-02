---
name: ticket-breakdown
description: How to break PRD stories and design into Jira-style tickets (epics, stories, tasks, spikes) with repo/service, dependencies, linked requirements and builtAgainst versions. Use when building the backlog.
user-invocable: false
metadata:
  category: process
---

# Ticket breakdown

**When to use:** in BACKLOG, and for new or changed tickets after a CR. One JSON file per ticket in `.forge/tickets/<ID>.json`, following `templates/ticket.template.json`.

## ID prefixes

| Prefix  | Use                        |
| ------- | -------------------------- |
| `EPIC-` | A group of related stories |
| `BE-`   | Backend                    |
| `FE-`   | Frontend                   |
| `DB-`   | Schema and migration       |
| `OPS-`  | DevOps                     |
| `QA-`   | Test infrastructure        |
| `SP-`   | Spike                      |
| `BUG-`  | Bug                        |
| `CH-`   | Change from a CR           |

Number tickets from 001 within each prefix.

## Rules

- **Split each story by layer** into DB, BE and FE tickets. Each ticket is assigned to exactly one agent.
- **Contract first:** a BE and FE ticket pair shares the same API operation (`operationId`) from `API_CONTRACT.yaml`. Put it in the description, so both can build in parallel.
- **`dependsOn`** lists only the tickets that truly block this one (FE does **not** depend on BE when it uses mocks).
- **`builtAgainst`** lists the current PRD, API contract and DB schema versions.
- **`linkedRequirements`** holds the FR or NFR IDs. Every Must FR needs at least one ticket.
- Each ticket's acceptance criteria are its share of the story's criteria, plus technical criteria ("migration is reversible").
- Ticket size is 1–5 points. Anything bigger is split; anything unknown becomes a spike with a time box.
- `repo` and `service` follow the chosen topology (`api`/`orders`, `web`/`shell`, and so on).

**Good:** `BE-012` "Create POST /orders (operationId createOrder)" for ST-009, depending on `DB-004`, 3 points.

**Bad:** `BE-012` "Implement checkout", with 13 points and no operationId: too big, and FE can't build against it in parallel.
