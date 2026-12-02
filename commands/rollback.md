---
description: Restore code and artifacts to a previous sprint tag or baseline on a new branch (never rewriting history) and record why in a change request.
argument-hint: '<sprint-tag | baseline-name>'
---

# /forge:rollback

Target: `$ARGUMENTS`

1. Load the `forge:forge-workflow` skill. Confirm that the target exists: a git tag (`sprint-2-end`) or `.forge/baselines/<name>.json`.
2. **Ask the user for the reason, and confirm.** Autopilot never rolls back on its own.
3. Start `forge:change-manager` (`analyze`) with "Rollback to <target>: <reason>". This creates a CR, which records what is lost.
4. Create the branch `rollback/<target>-<date>` from the target tag. **Never** use `reset --hard`, force-push, or rewrite `main`.
5. Restore `.forge/docs/**` to the baseline's versions on that branch. Mark tickets built after the target as `stale`.
6. Commit (`forge(ROLLBACK): restore <target> (CR-NNN)`). Tell the user how to review the branch and merge it.
