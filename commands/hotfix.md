---
description: Fast-path fix after release — bug ticket, fix branch from the release tag, tests, review, QA smoke, patch release — without sprint planning.
argument-hint: '"<bug description>"'
---

# /forge:hotfix

Bug: `$ARGUMENTS`

1. Load the `forge:forge-workflow` skill. The state must be `MAINTENANCE` (a release was approved at G6 and tagged).
2. Run `sprintforge hotfix "<bug description>"`. It:
   - creates a `BUG-NNN` ticket (P0) and the branch `hotfix/BUG-NNN-<slug>` from the latest `v<semver>` tag, in its own worktree;
   - starts the owning developer agent (**failing test first**, then the fix), then lint, typecheck, test and build, with up to 2 fix attempts;
   - starts `forge:code-reviewer` with the diff and the ticket only, then `forge:qa-engineer` (`smoke`);
   - starts `forge:release-manager` (`hotfix`) for the PATCH release notes, and stops at **G6**.
3. Show the user the G6 summary. **A person approves G6**, even for a hotfix: `sprintforge approve`. That tags `v<patch>` on the hotfix branch, merges it back into the main branch, and closes the bug.
4. If the command reports `blocked`, show the reason and ask the user how to proceed.
