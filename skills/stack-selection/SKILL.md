---
name: stack-selection
description: How to recommend a tech stack per layer with 2–3 scored options, a recommended pick and an ADR per major choice. Restricted to stacks that have a stack pack. Use in STACK_PROPOSAL.
user-invocable: false
metadata:
  category: design
---

# Stack selection

**When to use:** writing `TECH_STACK.md`. Never apply a fixed default: score the options against **this** project.

## Layers

- Frontend (+ mobile)
- UI kit
- State and data
- Backend
- API style
- Database (+ cache, search, vector)
- ORM and migrations
- Auth
- Messaging and jobs
- Infra and CI
- Observability
- Testing

## Criteria (score 1–5, weighted to fit the project)

| Criterion          | Ask                                      |
| ------------------ | ---------------------------------------- |
| Data shape         | Relational, or document?                 |
| Consistency        | Are transactions needed across entities? |
| Scale and traffic  | Expected RPS and data volume             |
| Real-time          | Live updates or collaboration?           |
| Team familiarity   | From intake: stack preferences           |
| Ecosystem maturity | Stable releases, maintainers, docs       |
| Hosting cost       | At MVP and at 10× scale                  |
| Time to market     | Scaffolds, batteries included            |
| Compliance         | GDPR, HIPAA, PCI needs                   |

## Table format, per layer

`| Option | Pros | Cons | Score | Pick |`. Then 1–2 sentences on why the pick wins for this project.

## Rules

- **Packs:** only recommend a stack that has a pack in `stack-packs/` (v1: `react-vite`, `nextjs`, `express`, `nestjs`; check the folder). Anything else must be marked **"no pack yet; generic rules will apply"**.
- **Check versions** with docs (the Context7 MCP or web search). Never recommend a retired or renamed library.
- **One ADR per major choice:** frontend, backend, database, API style, auth, repo setup, architecture.
- **Existing codebases** keep their current stack unless the user approves a change through an ADR.

**Bad:** "Backend: NestJS (industry standard)." There are no alternatives, no scores and no reason tied to this project.
