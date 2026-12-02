---
name: pr-review-checklist
description: The SprintForge PR review checklist and severity grading (blocker/major/minor/nit). Use for every code review, together with the automated quality gates.
user-invocable: false
metadata:
  category: quality
---

# PR review checklist

**When to use:** every PR or branch review. Run the automated checks first, then go through this list.

## Checklist

1. **Ticket and traceability:** the PR links its ticket and requirement, and the diff does only what the ticket asks.
2. **Contract:** request and response shapes match `API_CONTRACT.yaml` at the locked version.
3. **Coding standards:** follows `CODING_STANDARDS.md` and the pack's `review-rules.md`.
4. **Reuse:** does this already exist? Check `REUSE_REGISTRY.md` and search the codebase (see `forge:reuse-registry-check`).
5. **Types:** no `any` without a justification comment, and no unsafe casts that hide errors.
6. **Input validation** at every boundary (HTTP, queue, file, environment).
7. **Error handling:** typed errors, consistent responses, nothing swallowed, no stack traces sent to clients.
8. **Authorization:** checked on the server for every protected operation, including ownership.
9. **Config:** nothing hard-coded (URLs, keys, limits). New environment variables are in `.env.example`.
10. **Tests:** each acceptance criterion has a meaningful test that would fail if the feature broke. Coverage on changed files is at least 80%.
11. **Size:** files under about 300 lines, and functions within the complexity limits.
12. **Hygiene:** no dead code, commented-out blocks, stray logs or TODOs without a ticket.
13. **Commits:** Conventional Commits.
14. **Security smells:** SQL or HTML built from strings, `eval`, secrets, weak crypto.

## Severity

| Grade     | Meaning                                                                                                 | Blocks merge? |
| --------- | ------------------------------------------------------------------------------------------------------- | ------------- |
| `blocker` | Security hole, data loss, contract break, or build or test failure                                      | Yes           |
| `major`   | Bug, missing authorization or validation, an untested acceptance criterion, a reuse miss with real cost | Yes           |
| `minor`   | Maintainability or readability problem                                                                  | No            |
| `nit`     | Style preference that the tools don't catch                                                             | No            |

## Rules

- Each finding has a file, a line, the rule, the issue and a **concrete fix**.
- Don't approve with blocker or major findings. After 3 review loops, the Orchestrator escalates.
