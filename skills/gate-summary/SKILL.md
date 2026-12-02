---
name: gate-summary
description: Format the summary the Orchestrator shows the user at an approval gate (G1–G6). Use whenever SprintForge pauses for approval.
user-invocable: false
---

# Gate summary

A gate summary lets a busy person approve or push back in under two minutes. It is built from the files on disk, never from memory.

## Format

```markdown
## Gate G1 — PRD approval

**Ready for review:** PRD 1.0.0 (.forge/docs/PRD.md)
**Baseline if approved:** G1-2026-12-03 = PRD 1.0.0

### What it says

- 3–6 bullets: scope, users, top features, key NFRs.

### Decisions and assumptions to check

- Each item in ASSUMPTIONS.md since the last gate, plus any choice with real cost.

### Open questions (non-blocking)

- ...

### Risks

- Top 3 from the artifact, each with its mitigation.

**Next if approved:** STACK_PROPOSAL (solution-architect proposes the stack and repo setup).
```

Then ask with AskUserQuestion: **Approve** / **Request changes** (this opens a CR) / **Re-plan** (only at G4 and G5).

## What each gate checks

| Gate | Artifacts                                                 | Must also show                                                                     |
| ---- | --------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| G1   | PRD                                                       | Requirement count by MoSCoW; gaps still open                                       |
| G2   | TECH_STACK, ADRs                                          | Picks per layer; repo and architecture choice with its cost; stacks without a pack |
| G3   | HLD, LLD, ERD, DB schema, API contract, threat model, NFR | Contract version; top threats                                                      |
| G4   | Backlog, ROADMAP                                          | Sprints, goals and points; requirements with no ticket                             |
| G5   | Sprint demo, QA report, retro                             | Quality-gate results; acceptance criteria met or not; budget used                  |
| G6   | Release notes, traceability                               | Any MVP requirement without a passing test (this blocks the release)               |

## Rules

- Link file paths. Don't paste whole artifacts.
- Say plainly if anything is red: "2 P1 bugs open: release blocked."
