---
description: Restore code and artifacts to a previous sprint tag or baseline on a new branch (never rewriting history) and record why in a change request.
argument-hint: '<sprint-tag | baseline-name>'
---

# /forge:rollback

Target: `$ARGUMENTS`

1. Load the `forge:forge-workflow` skill. Confirm that the target exists: a git tag (`sprint-2-end`) or `.forge/baselines/<name>.json`.
2. **Ask the user for the reason, and confirm.** Autopilot never rolls back on its own.
3. Run `sprintforge rollback <target> --reason "<reason>"`. It creates the CR, the branch `rollback/<target>-<date>` with the target's files restored, and commits it. It **never** uses `reset --hard`, force-pushes, or rewrites `main`.
4. Mark tickets built after the target as `stale`, and start `forge:change-manager` (`analyze`) on the CR to record what is lost.
5. Tell the user how to review the branch (`git diff HEAD <branch>`) and merge it.
