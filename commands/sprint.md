---
description: Run or continue sprint n through the full loop — planning, contract lock, parallel build in worktrees, integration, dev test, PR review, merge, QA, demo, retro, tag and baseline — ending at gate G5.
argument-hint: '[n]'
---

# /forge:sprint

Arguments: `$ARGUMENTS`. If no sprint number is given, use the current or next sprint from `state.json`.

Load the `forge:forge-workflow` skill. Resume from the current sub-state if the sprint is already running.

1. **PLANNING:** start `forge:scrum-master` (`planning`). Every ticket must be `ready`.
2. **CONTRACT_LOCK:** start `forge:solution-architect` (`contract-lock`). If it returns blocked because of a breaking change, open a change request.
3. **BUILD:** start the developer agents **in parallel**, one Agent call per ticket, in the same message:
   - `forge:backend-developer` and `forge:frontend-developer`, which run in worktrees
   - `forge:devops-engineer` for OPS tickets

   Frontend builds against contract mocks. If `config.json` has `buildOrder: "backend-first"`, run the backend first. Respect `dependsOn`.

4. **INTEGRATION:** start the frontend tickets again in `integration` mode (real API). Run the contract check against the backend. In microservice setups, also run Pact.
5. **DEV_TEST:** check each developer result's `devTest`. Any failure goes back to the author.
6. **PR_REVIEW:** for each branch, start `forge:code-reviewer` with **only** the diff, the ticket, the standards and the specs. If it returns `changes_requested`, send the findings back to the author. **After 3 loops, escalate.**
7. **MERGE:** squash-merge approved branches with green checks. Update traceability (ticket → PR → tests). Start `forge:tech-writer` (`after-merge`).
8. **QA:** start `forge:qa-engineer` on the preview environment. P0 and P1 bugs are fixed this sprint (back to step 3 for the bug tickets).
9. **DEMO:** start `forge:product-manager` (`demo-acceptance`) and write `sprint-N/demo.md` from the template: the video or GIF, screenshots, how to run it, the acceptance status per story, and the preview URL.
10. **RETRO:** start `forge:scrum-master` (`retro`).
11. **Tag and baseline:** `git tag sprint-N-end`, and freeze `baselines/sprint-N.json`.
12. **SPRINT_REVIEW (G5):** show the gate summary.
    - **Supervised:** Approve / Request changes (opens a CR) / Re-plan.
    - **Autopilot:** continue only if every §16 gate is green and the budget allows.

The worktree manager and the automated quality tools arrive in build-plan Phase 6. Until then, run the checks that the project's `package.json` defines.
