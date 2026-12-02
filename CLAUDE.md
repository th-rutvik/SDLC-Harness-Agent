# CLAUDE.md: working on the SprintForge harness

This file guides Claude Code while **building SprintForge itself**. It is not shipped to users: plugins do not install `CLAUDE.md` into target projects. The Orchestrator's runtime rules will live in the `forge-workflow` skill (see `docs/DECISIONS.md` D-016).

## Read first

- `PROJECT_BRIEF.md`: the full specification.
- `docs/DECISIONS.md`: decisions that change or fill gaps in the brief. **Where they conflict, DECISIONS.md wins.**

## How we work

- Build one phase of `PROJECT_BRIEF.md` §21 at a time. Stop at the end of each phase for review, with one commit and one pull request per phase.
- A phase is done only when its "done when" check passes and `pnpm lint && pnpm typecheck && pnpm test` is green.
- Ask the owner before deciding anything the brief leaves open that is costly to reverse. Otherwise pick a sensible default and record it in `docs/DECISIONS.md`.
- Before relying on any tool, library or MCP server, confirm that it exists and find its current install command. Log the result in the verification table in `docs/DECISIONS.md`.
- No secrets in files (use `.env.example`). Synthetic data only.
- Conventional Commits. Small, composable modules. Every package has tests.

## Layout

| Path                              | What it is                                                                             |
| --------------------------------- | -------------------------------------------------------------------------------------- |
| `.claude-plugin/plugin.json`      | Plugin manifest (name `forge`, so commands are `/forge:*`)                             |
| `agents/`, `commands/`, `skills/` | Plugin components (filled in Phase 2)                                                  |
| `hooks/`                          | Plugin hooks: `.ts` files run directly by Node, with tests next to them                |
| `packages/core`                   | Schemas, state machine, versioned artifact store, ticket store, traceability (Phase 3) |
| `packages/parsers`                | Requirement document to Markdown (Phase 4)                                             |
| `packages/orchestrator`           | Agent SDK pipeline, gates, modes, worktrees (Phase 5)                                  |
| `packages/cli`                    | `sprintforge` binary, published as `@sprintforge/cli` (Phase 5)                        |
| `packages/server`                 | Fastify API, SSE, Slack (Phase 8)                                                      |
| `packages/dashboard`              | React + Vite + TanStack Router (Phase 8)                                               |
| `tests/`                          | Repo-level tests (for example, quality-gate proofs)                                    |

## Commands

```sh
pnpm install
pnpm lint        # ESLint flat config + typescript-eslint + sonarjs, zero warnings
pnpm typecheck   # tsc per package (via Turborepo) + hooks
pnpm test        # Vitest across all packages, hooks and tests/
pnpm build       # tsup per package, Vite for the dashboard
```

## Quality limits (brief §16, applied to this repo too)

- Cognitive complexity of 15 or less, cyclomatic complexity of 10 or less per function, files of 300 lines or less.
- No `any`. Type-only imports are written with `import type`.
- The `.claude/settings.json` hooks block dangerous Bash commands and format and lint every edited file.
