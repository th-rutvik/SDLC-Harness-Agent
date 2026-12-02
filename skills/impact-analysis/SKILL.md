---
name: impact-analysis
description: How to analyze the impact of a change request across requirements, artifacts, tickets, services, database, API, tests, effort, schedule and risk. Use in /forge:change and gate "Request changes".
user-invocable: false
metadata:
  category: process
---

# Impact analysis

**When to use:** for every change request, before the user decides.

## Work through every item, with evidence (IDs and paths)

1. **Requirements:** which FRs and NFRs are added, changed or removed.
2. **Artifacts and version bumps:** for each one (PRD, TECH_STACK, HLD, LLD, ERD, DB_SCHEMA, API_CONTRACT, UI spec, CODING_STANDARDS), give `from → to` and say why it is MAJOR, MINOR or PATCH.
3. **Tickets:** grep `.forge/tickets/` for the linked requirements and affected operations. Group them into not started, in progress and done. Done tickets may need rework tickets.
4. **Services and repos** affected.
5. **Database:** is a migration needed? Is it destructive (expand/contract)? Is a data backfill needed?
6. **API:** is it breaking? Any removed or renamed field, a stricter validation, or a changed status code is breaking. Name the oasdiff check.
7. **Tests:** which test IDs from TRACEABILITY.json must change, and which new tests are needed.
8. **Effort:** points for new and rework tickets, using `forge:estimation`.
9. **Schedule:** where it fits (this sprint or a later one), and how many sprints the deadline moves.
10. **Risks:** new or changed risks, each with a mitigation.

## Classification

- **MAJOR:** scope change, breaking API or destructive data change. Autopilot can never approve it.
- **MINOR:** additive.
- **PATCH:** a clarification with no code change.

**Bad:** "Impact: medium. Some tickets affected." This is not a decision a user can make.

**Good:** "4 tickets (BE-012, BE-013, FE-021 done; FE-022 not started); API_CONTRACT 1.1.0→2.0.0 (breaking: `price` → `unitPrice`); +8 points; +1 sprint."
