---
description: Create a change request with full impact analysis, let the user approve now / later / reject / modify, then apply it (version bumps, stale tickets, new tickets, re-plan).
argument-hint: '"<description of the change>"'
---

# /forge:change

Change: `$ARGUMENTS`

1. Load the `forge:forge-workflow` skill. Go to `CHANGE_REQUEST`, and remember the previous state.
2. Start `forge:change-manager` (`analyze`) with the description. It writes `.forge/changes/CR-NNN.md`.
3. Show the impact summary, then ask: **Approve now** / **Approve for a later sprint** / **Reject** / **Modify**.
   - **Autopilot:** it may approve MINOR or PATCH changes on its own. A MAJOR change always waits for the user.
   - **Modify:** take the user's edits and run step 2 again.
   - **Reject:** start the change-manager to record the rejection, return to the previous state, and stop.
4. **When approved:**
   1. Start `forge:change-manager` (`apply`). It marks stale tickets and creates new ones.
   2. Start the owning agents in `revise` mode to bump each artifact: the PM for the PRD, the architect for the HLD, contract and ADRs, the database-designer for the schema, the ui-ux-designer for the UI spec.
   3. Start `forge:scrum-master` (`replan`). It writes a before/after roadmap diff.
5. Commit (`forge(CHANGE_REQUEST): CR-NNN approved`), then return to the previous state. If the change affects the current sprint, return to that sprint's PLANNING.
