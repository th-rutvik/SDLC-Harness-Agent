---
name: adr-writing
description: How to write Architecture Decision Records — numbering, required sections, status lifecycle and superseding (never editing accepted ADRs). Use for every major technical decision.
user-invocable: false
metadata:
  category: design
---

# Writing ADRs

**When to use:** every major choice (stack per layer, repo setup, architecture, auth, API style, a significant library), and every change to one of those choices.

**File:** `.forge/docs/adr/ADR-NNNN-<kebab-title>.md`, from `templates/ADR.template.md`, numbered in sequence.

## Sections

1. **Status:** `proposed`, then `accepted` at a gate. Later it may become `superseded by ADR-NNNN` or `deprecated`.
2. **Context:** the forces at play, with links to the PRD IDs and NFRs.
3. **Options considered:** at least 2, each with pros and cons.
4. **Decision:** one sentence, active voice. "We will use PostgreSQL 17 as the primary store."
5. **Consequences:** positive, negative, and the follow-up work.
6. **Links:** related ADRs, the CR that caused it, and the PRD version.

## Rules

- **Never edit an accepted ADR** except its status line. To change a decision, write a new ADR that supersedes it, and set the old ADR's status to `superseded by ADR-NNNN`.
- One decision per ADR.
- Say what you gave up. Every option has costs.

**Good:** "ADR-0004: Use session cookies instead of JWT in localStorage. Reason: XSS exposure (NFR-006). Cost: CSRF protection needed."

**Bad:** editing ADR-0002 to change the database from MongoDB to PostgreSQL. The history is lost.
