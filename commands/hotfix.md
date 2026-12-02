---
description: Fast-path fix after release — bug ticket, fix branch from the release tag, tests, review, QA smoke, patch release — without sprint planning.
argument-hint: '"<bug description>"'
---

# /forge:hotfix

Bug: `$ARGUMENTS`

1. Load the `forge:forge-workflow` skill. The state must be `MAINTENANCE`.
2. Create a `BUG-NNN` ticket (P0 or P1) with steps to reproduce and the expected vs actual behavior.
3. Create the branch `hotfix/BUG-NNN-<slug>` from the latest release tag.
4. Start the owning developer agent. **Write a failing test first**, then the fix.
5. Start `forge:code-reviewer`, which gets the diff and the ticket only.
6. Start `forge:qa-engineer` for a smoke run of the affected journeys.
7. Start `forge:release-manager` (`hotfix`) to prepare the PATCH release. **A person approves G6**, even for a hotfix.
8. Merge the fix back into the main branch.
