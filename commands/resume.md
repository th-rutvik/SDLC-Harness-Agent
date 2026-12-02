---
description: Resume a SprintForge project from .forge/state.json and continue the state machine to the next gate (or the end in autopilot).
argument-hint: '[--yes]'
---

# /forge:resume

Arguments: `$ARGUMENTS`

1. Load the `forge:forge-workflow` skill.
2. Read `.forge/state.json`. If it is missing, tell the user to run `/forge:start`.
3. **If the state is `AWAITING_APPROVAL`:** show the gate summary again (`forge:gate-summary`) and ask for a decision.
   - **Approve:** freeze the baseline and continue.
   - **Request changes:** run `/forge:change`.
   - **Re-plan:** run `/forge:plan`.
4. **If the state is `BLOCKED` or `BUDGET_PAUSED`:** show why, and ask how to continue.
5. **Otherwise, run the next states in order.** Delegate each one to its owning agent:

| State             | Agent (mode)                                                                                                                             |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| STACK_PROPOSAL    | solution-architect (`stack`)                                                                                                             |
| TOOL_SETUP        | Orchestrator runs `/forge:mcp`; select packs and skills; write `toolchain.json`; copy pack skills to `.claude/skills/`                   |
| ARCHITECTURE      | database-designer, ui-ux-designer and solution-architect (`architecture`). Run the designers first when the architect needs their output |
| BACKLOG / ROADMAP | scrum-master (`backlog`, then `roadmap`)                                                                                                 |
| SPRINT(n)         | `/forge:sprint`                                                                                                                          |
| RELEASE           | release-manager (`prepare`); security-reviewer                                                                                           |

6. **Stop at each gate** that pauses in the current mode (see the gate table in forge-workflow).
7. **Finish with a short status.**
