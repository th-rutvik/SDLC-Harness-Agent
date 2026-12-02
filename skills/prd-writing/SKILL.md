---
name: prd-writing
description: How to write a SprintForge PRD.md — required sections, IDs, measurable goals, scope tiers and version history. Use when writing or revising the PRD.
user-invocable: false
metadata:
  category: process
---

# PRD writing

**When to use:** to write PRD 1.0.0, or any later revision. Follow `templates/PRD.template.md`.

## Required sections, in order

1. Overview
2. Problem
3. Goals and metrics
4. Personas
5. Scope (MVP / Later / Out)
6. Functional requirements (`FR-NNN`)
7. User stories with Given/When/Then
8. NFRs
9. Integrations
10. Assumptions
11. Risks
12. Open questions
13. **Version history**

## Rules

- **Goals are measurable:** a metric, a target and a time frame. "Activation: 40% of sign-ups create a first project within 7 days."
- **Scope has three tiers.** MVP = the Must items. Later = Should and Could. Out = Won't, plus anything the user excluded.
- **Each FR** has an ID, a one-sentence statement, a MoSCoW priority, the stories that cover it, and its source (an extract ID or a discovery answer).
- **Stories** are `ST-NNN` and link to their FRs.
- **NFRs** are numeric where possible, and each names the check that verifies it (Lighthouse, k6, axe, and so on).
- **Assumptions** copies the relevant entries from `ASSUMPTIONS.md`.
- **Risks:** likelihood, impact, mitigation.
- **No solution design.** Name no frameworks or tables; that is the architect's job.
- **Version history:** one row per version, with date, summary and CR.

**Good FR:** `FR-004` (Must) "A shopper can apply one discount code per order; invalid or expired codes show a reason." Covered by ST-006 and ST-007. Source: extract FR-004.

**Bad FR:** "The system should have a modern discount engine using Redis." It isn't testable, and it is a solution, not a requirement.
