---
name: acceptance-criteria-gherkin
description: How to write acceptance criteria as Given/When/Then that map one-to-one to automated tests. Use for PRD stories, tickets and test plans.
user-invocable: false
metadata:
  category: process
---

# Acceptance criteria (Given / When / Then)

**When to use:** every story and every ticket. QA turns each criterion into at least one test ID.

**Format:** `Given <context/state>, When <single action>, Then <observable outcome>[, And <outcome>]`

## Rules

- **One action per criterion.** Two "When"s means two criteria.
- **The outcome is observable** by a test: UI text, an HTTP status, a stored record, an email sent. Never "works correctly".
- **Use concrete, synthetic values:** `Given a cart total of $50.00 and code SAVE10 (10%)`.
- **Cover** the happy path, each business rule, validation errors, authorization (a user from the wrong role or account), and the empty state.
- **NFR criteria use numbers:** `Then the response p95 is under 300 ms at 50 RPS`.

**Good:**

- `Given a signed-in shopper with $50.00 in the cart, When they apply code SAVE10, Then the total shows $45.00 And the code appears as applied`
- `Given code OLD5 expired yesterday, When the shopper applies it, Then the message "This code has expired" appears And the total is unchanged`

**Bad:**

- `Then discounts work properly`: not observable
- `When the user applies a code and checks out`: two actions
