---
description: (Re)generate the backlog and roadmap — tickets, estimates, dependency graph, sprint plan and traceability coverage — then stop at gate G4.
argument-hint: '[--replan]'
---

# /forge:plan

Arguments: `$ARGUMENTS`

1. Load the `forge:forge-workflow` skill. Check that G3 (architecture) has been approved: a G3 baseline must exist. If it hasn't, stop and say what is missing.
2. **Without `--replan`:**
   1. Start `forge:scrum-master` in `backlog` mode. Its inputs are the PRD, the design docs, the UI spec, `toolchain.json` (packs) and `templates/ticket.template.json`.
   2. Start it again in `roadmap` mode.
3. **With `--replan`:** start it in `replan` mode. It keeps done tickets and writes a before/after roadmap diff.
4. **Check the result:**
   - The dependency graph has no cycles.
   - Every Must FR is covered.
   - Every sprint is within capacity.
   - `TRACEABILITY.json` is updated.
5. **Go to `ROADMAP_REVIEW` (G4).** Show the gate summary, and follow the mode for pausing.
