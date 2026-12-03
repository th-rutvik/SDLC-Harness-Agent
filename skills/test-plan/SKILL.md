---
name: test-plan
description: How QA writes a sprint test plan that maps every acceptance criterion to test IDs across unit, integration, E2E, contract, visual, accessibility and performance layers, plus exploratory charters.
user-invocable: false
metadata:
  category: quality
---

# Test plan

**When to use:** QA, at the start of the QA state each sprint. Write `.forge/sprints/sprint-N/test-plan.md` from the QA template.

## Structure

1. **Scope:** the sprint's tickets and stories, the preview URL, and the baseline (artifact versions).
2. **Traceability table:**
   `| Requirement | Story | Criterion | Test IDs | Layer | Status |`
   Test IDs: `UT-*` unit, `IT-*` integration, `E2E-<AREA>-NN`, `CT-*` contract, `VR-*` visual, `A11Y-*`, `PERF-*`.
3. **Layer strategy:**
   - Business rules → unit
   - API with DB → integration (Testcontainers)
   - User journeys → E2E (Playwright)
   - API vs spec → contract (Schemathesis; Pact between services)
   - UI vs design → visual
   - Each new screen → axe
   - Key pages → Lighthouse
4. **Exploratory charters:** 2–4 per sprint, in the form "Explore <area> with <resource> to discover <risk>", each time-boxed to 20 minutes.
5. **Entry and exit criteria:** entry is a preview environment that is up, with seeded synthetic data. Exit is the §16 thresholds.

## Rules

- Each acceptance criterion maps to one or more test IDs. Anything left over goes in **Uncovered criteria** (QA flags these, and they block release if they are MVP).
- Test data is synthetic, and created by tests or seed scripts.
- Report every test in the result `data.tests` as `{ id, result, requirements }`. The Orchestrator builds `.forge/TRACEABILITY.json` from these; do not edit it.

**Bad:** "Test checkout flow end to end." There are no IDs, no criteria mapping, and no layer.
