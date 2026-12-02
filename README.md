# SprintForge

A multi-agent Agile delivery harness for Claude. You describe what you want to build, and an Orchestrator runs specialist agents the way a real team works: intake, PRD, architecture, backlog, sprints with review and QA, demo and release. Every artifact is versioned.

> **Status: Phase 1 of 10 (harness skeleton).** The monorepo, tooling, plugin manifest and guardrail hooks are in place. Agents and `/forge:*` commands arrive in Phase 2. See `PROJECT_BRIEF.md` §21 for the build plan and `docs/DECISIONS.md` for decisions made so far.

## Requirements

- Node.js 24 or later (26 recommended, see `.nvmrc`)
- pnpm 10 (`corepack enable`)
- For the CLI, server and dashboard (later phases): an Anthropic API key in `ANTHROPIC_API_KEY`, or Amazon Bedrock or Google Vertex AI. A claude.ai login is not supported for these.

## Try Phase 1

```sh
pnpm install
pnpm lint && pnpm typecheck && pnpm test
pnpm build
node packages/cli/dist/bin.js --help
pnpm --filter @sprintforge/dashboard dev     # dashboard skeleton on http://localhost:5173
claude plugin validate .                     # checks the Claude Code plugin manifest
```

Try the Bash guard hook directly:

```sh
echo '{"tool_input":{"command":"git push --force origin main"}}' | node hooks/guard-bash.ts; echo "exit $?"
# [sprintforge guard-bash:force-push-protected] Refusing to force-push ... exit 2
```

## Repository layout

```
.claude-plugin/plugin.json   plugin manifest (plugin "forge" → /forge:* commands)
agents/ commands/ skills/    plugin components (Phase 2)
hooks/                       guard-bash, format-lint, validate-agent-output (+ tests)
packages/
  core/          schemas, state machine, versioned artifacts, tickets, traceability
  parsers/       requirement documents → Markdown
  orchestrator/  Claude Agent SDK pipeline, gates, modes, worktrees
  cli/           `sprintforge` binary (npm: @sprintforge/cli)
  server/        Fastify API, live events, Slack approvals
  dashboard/     React 19 + Vite + Tailwind v4 + TanStack Router
tests/           repo-level checks (quality-gate proof)
docs/DECISIONS.md
```

## Hooks

| Hook                       | Event                    | What it does                                                                                                                                 |
| -------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `guard-bash.ts`            | PreToolUse (Bash)        | Blocks deleting the filesystem root or home folder, force-pushing to main or master, production deploys, `publish`, and reading `.env` files |
| `format-lint.ts`           | PostToolUse (Edit/Write) | Runs Prettier and ESLint on the changed file and sends lint errors back to the agent                                                         |
| `validate-agent-output.ts` | SubagentStop             | Stub; schema validation arrives in Phase 3                                                                                                   |

If you work on this repo with the `forge` plugin also installed, the hooks run twice. Disable the plugin while developing.

## Licence

MIT
