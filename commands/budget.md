---
description: Show and set SprintForge cost budgets (per run and per sprint), with usage per agent, ticket and sprint.
argument-hint: '[--run <usd>] [--sprint <usd>]'
---

# /forge:budget

Arguments: `$ARGUMENTS`

1. Read `budgets` in `.forge/config.json` and the entries in `.forge/logs/usage.jsonl`.
2. **With `--run` or `--sprint`:** update the budget, append an event and commit.
3. **Show:**
   - the run total, the current sprint total, and the percentage of each budget
   - the top agents and tickets by cost
   - the warning state (≥ 80% is a warning; 100% enters `BUDGET_PAUSED`)

   Inside Claude Code, the usage figures are estimates unless the CLI runtime (build-plan Phase 5) recorded them. Say which.
