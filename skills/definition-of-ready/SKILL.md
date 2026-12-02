---
name: definition-of-ready
description: The Definition of Ready a ticket must meet before it can enter a sprint, and how to check it. Use in roadmap and sprint planning.
user-invocable: false
metadata:
  category: process
---

# Definition of Ready (DoR)

**When to use:** before you put a ticket in a sprint. A ticket that fails any check stays `todo`, with the reason recorded in its `history`.

## A ticket is `ready` only if

1. It has acceptance criteria (Given/When/Then), at least one.
2. `linkedRequirements` names at least one FR or NFR that exists in the current PRD.
3. The design it needs exists at a version: the API operation in `API_CONTRACT.yaml`, the table in `DB_SCHEMA.md`, the screen in `ui/SCREENS.md`.
4. `builtAgainst` matches the latest approved versions. Otherwise it is `stale`, and a CR must re-evaluate it.
5. Every ticket in `dependsOn` is `done`, or is planned earlier in the same sprint.
6. It is estimated at 5 points or fewer, and has an assignee agent.
7. Its `repo` and `service` are set.

## Output

Set `status: "ready"`, and append to `history`:
`{ "at": "<ISO>", "by": "scrum-master", "event": "ready", "note": "DoR passed" }`.

**Bad:** marking FE-021 ready while `createOrder` isn't in the contract yet. The FE mock server can't be generated, and the parallel build stalls.
