# SprintForge

A multi-agent Agile delivery harness for Claude. You describe what you want to build, and an Orchestrator runs specialist agents the way a real team works: intake, PRD, architecture, backlog, sprints with review and QA, demo and release. Every artifact is versioned.

> **Status: Phase 8 of 10 (done).** The Claude Code plugin works (16 agents, 17 `/forge:*` commands, 33 skills, templates, `react-vite` and `express` packs), and `@sprintforge/core` provides the schemas, state machine, versioned artifact store with baselines, ticket store, traceability, agent loader and logs. `@sprintforge/parsers` converts PDF, DOCX, XLSX, CSV, PPTX, images (offline OCR) and HTML into Markdown for the document-analyst. `@sprintforge/orchestrator` runs the agents through the Claude Agent SDK, and the `sprintforge` CLI (`start`, `resume`, `approve`, `status`, `mode`, `budget`, `parse`) takes a project from intake to an approved roadmap and then through sprints: worktrees per ticket, dev-test, independent review, squash-merge, QA, demo, retro, quality gates, tags and baselines, plus change requests, rollback, releases and hotfixes. `sprintforge serve` starts the API and a web dashboard where every gate can be approved; try it without an API key with `sprintforge serve --demo` in an empty folder. Gates can also be approved from Slack (`docs/slack.md`). See `PROJECT_BRIEF.md` §21 for the build plan and `docs/DECISIONS.md` for decisions made so far.

## Use it in Claude Code

```sh
mkdir my-project && cd my-project
claude --plugin-dir /path/to/sprintforge
```

Then, inside Claude Code:

```text
/forge:start --doc /path/to/sprintforge/examples/online-store-prd.pdf     # path A: you have a requirement doc
/forge:start --idea "A shared to-do app for households"                    # path B: you only have an idea
/forge:status
/forge:resume
```

`/forge:start` runs intake, then document analysis (path A) or a discovery interview (path B), and stops at gate G1 with a versioned `.forge/docs/PRD.md`. Add `--mode autopilot --yes` to run without questions; every assumption is logged in `.forge/ASSUMPTIONS.md`.

| Folder         | Contents                                                                                                                                                          |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agents/`      | 16 specialists. Least-privilege tools; none can start other agents; reviewers and security are read-only                                                          |
| `commands/`    | `/forge:start`, `status`, `resume`, `plan`, `sprint`, `review`, `qa`, `demo`, `change`, `history`, `diff`, `rollback`, `hotfix`, `trace`, `mode`, `mcp`, `budget` |
| `skills/`      | `forge-workflow` (the Orchestrator's rules), the result contract, gate summaries, and the process, design and quality skills                                      |
| `templates/`   | PRD, HLD, ADR, ticket, CR, sprint plan, demo, retro, QA report, PR review, release notes, intake, config                                                          |
| `stack-packs/` | `react-vite` and `express`: scaffold, config, skills, review rules, coding standards                                                                              |
| `examples/`    | Synthetic requirement docs (PDF, DOCX, MD) and idea prompts                                                                                                       |

## Requirements

- Node.js 24 or later (26 recommended, see `.nvmrc`)
- pnpm 10 (`corepack enable`)
- For the CLI, server and dashboard: an Anthropic API key in `ANTHROPIC_API_KEY`, or Amazon Bedrock or Google Vertex AI. A claude.ai login is not supported for these.

## Develop the harness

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
