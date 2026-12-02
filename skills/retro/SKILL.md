---
name: retro
description: How to run a sprint retrospective from evidence — metrics, what went well, what to change, and lessons appended to LEARNINGS.md. Use at the end of each sprint.
user-invocable: false
metadata:
  category: process
---

# Sprint retro

**When to use:** in the RETRO state, before tagging and the G5 gate. Write `sprint-N/retro.md` from `templates/retro.template.md`.

## Gather metrics first (from files, not memory)

- Points committed vs done; velocity
- Review loops per PR (from the review reports); PRs that hit the 3-loop limit
- QA: bugs found by priority; escaped bugs from earlier sprints
- Quality gates: which ones failed, and how often
- Cost: tokens or dollars per agent and per ticket (`logs/usage.jsonl`)
- Blocked time and the questions sent to the user

## Then write

- **Went well:** up to 3 items, each backed by evidence.
- **To improve:** up to 3, each with a cause and one concrete action, owned by an agent or by the Orchestrator.
- **Lessons:** append to `.forge/LEARNINGS.md` as `- [sprint-N] <rule agents should follow> (evidence: <file or ticket>)`.

## Rules

- Lessons are short rules an agent can act on. "Generate the API client before writing forms (FE-021 needed 2 extra review loops for type drift)."
- Never blame an agent. Fix the process, the skill or the template.
- If a lesson should change a skill or template, raise it in the retro as a proposed harness change.

**Bad:** "Communication could be better." There is no evidence and no action.
