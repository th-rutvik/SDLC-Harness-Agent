---
name: user-stories-invest
description: How to write user stories that meet INVEST (Independent, Negotiable, Valuable, Estimable, Small, Testable). Use when writing PRD stories or splitting tickets.
user-invocable: false
metadata:
  category: process
---

# User stories (INVEST)

**When to use:** writing the stories in the PRD, or splitting a story that is too big during backlog work.

**Format:** `ST-NNN: As a <persona>, I want <capability>, so that <benefit>.` Add the FR links and Given/When/Then criteria (see `forge:acceptance-criteria-gherkin`).

## INVEST check

| Letter      | Ask                                                   | Fix if it fails                                  |
| ----------- | ----------------------------------------------------- | ------------------------------------------------ |
| Independent | Can it ship without another story in the same sprint? | Merge the pair, or reorder them                  |
| Negotiable  | Does it describe the need, not the UI pixels?         | Remove implementation detail                     |
| Valuable    | Would a persona notice it shipped?                    | Merge technical slices into the story they serve |
| Estimable   | Could a developer size it?                            | Add criteria, or run a spike                     |
| Small       | Does it fit in ≤ 5 points, so one ticket per layer?   | Split it (see below)                             |
| Testable    | Does every criterion have an observable outcome?      | Rewrite the criteria                             |

## Ways to split

- by workflow step
- by business rule
- by data variation
- by role
- happy path first, then edge cases
- read before write

**Good:** "ST-006: As a shopper, I want to apply a discount code at checkout, so that I pay the promotional price." Links FR-004. Three criteria cover valid, expired and invalid codes.

**Bad:** "As a developer, I want a discounts table, so that discounts work." This is a task, not a story. It belongs inside the ticket for ST-006.
