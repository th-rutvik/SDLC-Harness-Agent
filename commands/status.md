---
description: Show SprintForge status — current phase and sprint, pending gate, board summary, blockers, stale tickets and budget used.
---

# /forge:status

Load the `forge:forge-workflow` skill. Then read these files and report. **Read only: change nothing.**

- `.forge/state.json`: the state, mode, sprint and pending gate
- `.forge/tickets/*.json`: count by status, per sprint. List anything `blocked` or `stale`.
- `.forge/logs/events.jsonl`: the last 5 transitions
- `.forge/logs/usage.jsonl` and `.forge/config.json`: budget used, as a percentage of the run and sprint budgets
- `.forge/ASSUMPTIONS.md`: entries added since the last gate
- `.forge/changes/`: any CRs that are `proposed` or `approved` and not yet done

Format:

```
State: SPRINT(2) › BUILD   Mode: supervised   Pending gate: —
Board (sprint 2): todo 0 · ready 2 · in_progress 3 · in_review 1 · done 4 · blocked 0 · stale 1
Blockers: FE-021 stale (built against API 1.1.0; current 1.2.0, CR-003)
Budget: run 41% · sprint 63%
Next: finish BUILD → INTEGRATION
```
