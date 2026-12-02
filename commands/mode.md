---
description: Change the delivery mode — supervised (pause every sprint), checkpoint (pause at PRD, architecture, release) or autopilot (stop only on failures, blocking questions or budget).
argument-hint: '<supervised|checkpoint|autopilot>'
---

# /forge:mode

New mode: `$ARGUMENTS`

1. Check that the value is `supervised`, `checkpoint` or `autopilot`.
2. Update `mode` in `.forge/state.json` and in `.forge/intake.json` (bump the intake version).
3. Append an event (`"summary": "mode supervised → autopilot"`) and commit.
4. Remind the user what the new mode does:
   - **Autopilot** never approves MAJOR changes or G6, and never continues past 100% of the budget.
   - In **Checkpoint**, G2, G4 and G5 auto-continue.
