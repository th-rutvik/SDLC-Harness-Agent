# Decisions log

Choices that `PROJECT_BRIEF.md` leaves open, or that change it. Newest last.
Each entry says what was decided, why, and who decided ("owner" = the product owner, "build" = made during the build and open to review).

## Phase 0: kickoff (2026-12-02)

**D-001 Where the harness is built** (owner)
Built in a cloud workspace and pushed to GitHub `th-rutvik/SDLC-Harness-Agent` (the owner's chosen repo; the product, plugin and package names stay SprintForge / `forge` / `@sprintforge/*`). One commit and one pull request per build-plan phase.

**D-002 Node.js version** (owner)
Develop on Node 26 (the Active LTS since October 2026). `engines.node` is `>=24`. CI runs on Node 24 and 26.
Note (build): the Phase 1 workspace ran Node 22.23 because installing Node 26 there was not permitted. CI on Node 24 and 26 is the source of truth.

**D-003 Plugin layout** (owner)
`agents/`, `skills/`, `commands/` and `hooks/` sit at the repo root, with only `plugin.json` inside `.claude-plugin/`. This replaces the `.claude/agents/` paths in brief §2 and §19. `.claude/settings.json` is only for working on the harness itself. The Agent SDK runtime loads the same root folders, so each agent is still defined in one place.

**D-004 Names** (owner, plus a build finding)

- The plugin is named `forge`, so commands are `/forge:*`.
- The CLI binary is `sprintforge`. There is no `forge` binary (it clashes with Foundry) and no `sf` binary (it clashes with the Salesforce CLI). The `sforge` alias is allowed but not added yet.
- Build finding: the unscoped npm name `sprintforge` is already taken by an unrelated "SprintForge" sprint-planning CLI (checked 2026-12-02). Our CLI is published as **`@sprintforge/cli`** (binary `sprintforge`), and the quickstart will use `npx @sprintforge/cli`, not `npx sprintforge`.

**D-005 Licence and npm scope** (owner)
MIT. Scope `@sprintforge/*`. On 2026-12-02 npm reported the scope as unclaimed ("Scope not found"). Nothing has been published, and the scope has not been reserved. Reserving it needs an npm account action by the owner.

**D-006 Phase "done when" checks** (owner)

- Phase 2 may rely on Claude Code's own PDF reading. Phase 4 makes parsing reliable.
- Phase 5 is done when a run reaches **G4 (roadmap approved)**.
- Sprint 0 moves to Phase 6.

**D-007 Dashboard router** (owner)
TanStack Router. Brief §20.2 ("React Router") is superseded.

**D-008 Lint stack** (owner, plus build findings)

- `eslint@9.39.5` and `eslint-plugin-sonarjs@4.2.3`, which supports ESLint 8, 9 and 10.
- Proof: `tests/quality-gates.test.ts` lints `tests/fixtures/too-complex.js` with the repo config and checks that `sonarjs/cognitive-complexity` (55 against a limit of 15), `complexity` (17 against 10) and `sonarjs/no-nested-conditional` fire. It runs in CI.
- Build finding: **ESLint 9 is end-of-life.** npm marks 9.39.5 as deprecated ("no longer supported"), and ESLint 10 has been current since 2026-02-06. On a throwaway copy, the same config on ESLint 10.16 fired the same sonarjs rules. The dashboard files showed type-resolution errors there that were not investigated. **Recommendation:** move to ESLint 10 in a small follow-up PR.

**D-009 TypeScript 6.0, not 7** (build)
TypeScript 7.0 (the native Go compiler) is npm `latest`, but `typescript-eslint@8.74` requires `typescript <6.1`, and type-aware linting is a quality gate. Pinned `typescript@~6.0.3`. Revisit when typescript-eslint supports TS 7.

**D-010 Authentication for SDK runtimes** (owner)
The CLI, server and dashboard use `ANTHROPIC_API_KEY`, with Amazon Bedrock or Google Vertex AI as options. They never use a claude.ai login. Anthropic does not allow third-party products to offer claude.ai login.

**D-011 Least privilege** (owner)
Plugin agents cannot set `hooks`, `mcpServers` or `permissionMode` in their frontmatter. Each agent's limits are therefore enforced through `tools` and `disallowedTools`, plus global hooks. The parallel builders use `isolation: "worktree"`.

**D-012 MarkItDown** (owner)
Only Microsoft's official `markitdown-mcp` (PyPI) is used, run through `uvx markitdown-mcp`. Lookalike packages (`markitdown-mcp-server`, `markitdown-mcp-npx`, ...) are not used.

**D-013 Tool verification policy** (owner)
Each tool, library and MCP server is verified in the phase that first needs it, and logged in the table below.

## Phase 1: harness skeleton (2026-12-02)

**D-014 Hooks are TypeScript files run without a build step** (build)
Hook scripts are `.ts` files run with Node's built-in type stripping (`node hooks/guard-bash.ts`). `erasableSyntaxOnly` keeps them to syntax Node can strip, and `engines >=24` guarantees support.

**D-015 What the Bash guard covers** (build)
It blocks:

- `rm` aimed at `/`, `~` or `$HOME`, and `--no-preserve-root`
- force-pushes to `main`/`master`, or force-pushes with an implicit target
- `vercel --prod`, `netlify deploy --prod`, `terraform apply|destroy` with a prod target, `kubectl|helm` with a prod context
- `npm|pnpm|yarn publish` and `changeset publish` (nothing is published until a person approves a release)
- any reference to `.env*` files except `.example`, `.sample` and `.template`. This also blocks `cp .env.example .env`, so people create their `.env` themselves.

It is a guardrail, not a sandbox.

**D-016 Orchestrator rules must ship as a skill** (build, for Phase 2)
Plugins do not ship `CLAUDE.md` into the projects where they are installed. This repo's `CLAUDE.md` is for developing the harness. The Orchestrator rules (workflow, state machine, gates, versioning) will live in the `forge-workflow` skill, which every `/forge:*` command loads.

**D-017 `.mcp.json.example` lists only verified servers** (build)
Playwright, Chrome DevTools and MarkItDown. GitHub, Figma, Context7, Postgres, Slack, Notion, Jira and Linear are added in the phase that first needs them, after verification. A root `.mcp.json` would be loaded automatically by the plugin, so it is git-ignored.

**D-018 Lint and tests run from the root** (build)
One ESLint flat config and one Vitest config (with projects) at the root, instead of one per package. This is simpler and keeps one set of thresholds. Turborepo runs `build` and `typecheck` per package.

**D-019 Build tool** (build)
`tsup@9` as in the brief. It is maintained, so `tsdown` was not needed.

**D-020 Copyright holder** (build, owner to confirm)
The LICENSE names "SprintForge contributors". Confirm or give the legal name.

**D-021 Updated brief not received** (build)
The owner's updated `PROJECT_BRIEF.md` did not arrive with the Phase 1 request, so the original brief is committed. Where they conflict, the decisions in this file win until the updated brief replaces it.

## Tool verification log

| Tool                                                                                                                                                                        | Phase | Status              | Notes                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------------------- | ------------------------------------------------------------------------------------ |
| `@anthropic-ai/claude-agent-sdk`                                                                                                                                            | 0     | Verified            | Renamed from Claude Code SDK; API-key auth only for third-party products             |
| Claude Code plugins                                                                                                                                                         | 1     | Verified            | `claude plugin validate .` passes (warning: no icon, deferred to Phase 10)           |
| Node.js 26 LTS                                                                                                                                                              | 0     | Verified            | LTS since 2026-10; Node 27+ moves to yearly releases                                 |
| pnpm 10.28, Turborepo 2.11, tsup 9.0                                                                                                                                        | 1     | Verified            |                                                                                      |
| TypeScript 6.0.3                                                                                                                                                            | 1     | Verified            | See D-009                                                                            |
| ESLint 9.39.5 + typescript-eslint 8.74 + sonarjs 4.2.3                                                                                                                      | 1     | Verified            | See D-008 (ESLint 9 is end-of-life)                                                  |
| Vitest 5.1, Vite 8.4, React 19.3, TanStack Router 1.170, Tailwind 4.3                                                                                                       | 1     | Verified            |                                                                                      |
| husky 9, lint-staged 17, Changesets 3.1                                                                                                                                     | 1     | Verified            |                                                                                      |
| GitHub Actions: checkout v7, setup-node v7, pnpm/action-setup v6                                                                                                            | 1     | Verified            | Latest major tags on 2026-12-02                                                      |
| `@playwright/mcp`                                                                                                                                                           | 0     | Verified            | `npx @playwright/mcp@latest`                                                         |
| `chrome-devtools-mcp`                                                                                                                                                       | 0     | Verified            | `npx -y chrome-devtools-mcp@latest`                                                  |
| `markitdown-mcp` (Microsoft)                                                                                                                                                | 0     | Verified            | `uvx markitdown-mcp`                                                                 |
| `create-vite` 9.4 (`--template react-ts`)                                                                                                                                   | 2     | Verified            | Now defaults to oxlint + TS 7; the pack uses its own template (D-029)                |
| Express 5.3, Zod 4.6, helmet 8.3, pino 10.4, pino-http 11, supertest 7.3, tsx 4.23                                                                                          | 2     | Verified            | express pack scaffold green                                                          |
| TanStack Query 5.108, MSW 3.0, orval 8.51, @faker-js/faker 10.6, Testing Library 16.3                                                                                       | 2     | Verified            | react-vite pack scaffold and orval generation green                                  |
| dependency-cruiser 18.9, jscpd 5.4, @axe-core/playwright 4.14, @playwright/test 1.65                                                                                        | 2     | Verified (npm)      | Used from Phase 6                                                                    |
| Claude Code CLI 2.1.334: `-p`, `--plugin-dir`, `--max-budget-usd`, `--output-format`                                                                                        | 2     | Verified            | live-e2e workflow                                                                    |
| actions/upload-artifact v7                                                                                                                                                  | 2     | Verified            |                                                                                      |
| XState 5.33, Zod 4.6, semver 7.8, simple-git 4.1, yaml 2.9                                                                                                                  | 3     | Verified            | `@sprintforge/core`                                                                  |
| unpdf 2.2, mammoth 1.13, turndown 7.2, @joplin/turndown-plugin-gfm 1.0.71, jszip 3.10, fast-xml-parser 5.12, papaparse 5.7, tesseract.js 7.0 (+ @tesseract.js-data/eng 1.0) | 4     | Verified            | `@sprintforge/parsers`; all examples convert                                         |
| SheetJS `xlsx` (npm)                                                                                                                                                        | 4     | Rejected            | Stale 0.18.5 on npm with CVEs; CDN not reachable (D-037)                             |
| MarkItDown CLI                                                                                                                                                              | 4     | Verified (optional) | Installed in the dev workspace; used when `preferMarkItDown`                         |
| @anthropic-ai/claude-agent-sdk 0.3.334 (`query`, `Options`, result message fields)                                                                                          | 5     | Verified            | From installed type definitions                                                      |
| commander 15.1, @clack/prompts 1.9, picocolors 1.1                                                                                                                          | 5     | Verified            | `@sprintforge/cli`                                                                   |
| Figma, shadcn, Context7, SonarQube, Jira, Linear, GitHub, Postgres, Slack, Notion MCPs                                                                                      | —     | Pending             | Verify in the phase that first needs each                                            |
| `fastify` 5.12.8, `fastify-type-provider-zod` 7.0.0 (Zod ≥4.2), `@fastify/swagger` 9.9.5, `@fastify/static` 11.0.0, `@fastify/multipart` 10.1.9                             | 8     | Verified            | npm, not deprecated; v7 serializes `z.output`. Used in `@sprintforge/server` (D-052) |
| `@tanstack/react-query` 5.108.4, `@slack/bolt` 5.1.0, `diff` 9.0.0                                                                                                          | 8     | Verified (npm)      | Used in the dashboard and Slack parts of Phase 8                                     |
| oasdiff, Schemathesis, Pact, Stryker, Lighthouse CI, axe-core                                                                                                               | —     | Pending             | Phase 6                                                                              |

## Phase 2: agents, commands, templates, skills (2026-12-03)

**D-022 Only the Orchestrator delegates** (build)
Claude Code now lets sub-agents start sub-agents, up to three levels deep. The brief (§2.1) assumed they couldn't. To keep one point of control, every specialist lists `Agent` in `disallowedTools` and leaves it out of `tools`. A structure test enforces this.

**D-023 Skills are namespaced and loaded twice** (build)
Plugin skills are namespaced `forge:<skill>`. Preloading plugin skills through an agent's `skills:` frontmatter has been unreliable in some Claude Code versions (a reported bug, since fixed). So each agent lists its skills in frontmatter **and** tells itself in the body to load them with the Skill tool. Skill folders are flat (`skills/<name>/`, with the category in `metadata.category`) because plugin discovery reads one level only.

**D-024 Commands stay in `commands/`** (build)
`commands/*.md` is now the older format (skills can act as commands), but it is still supported, and it matches brief §19. Knowledge skills set `user-invocable: false`, so the only `/forge:*` entries are the 17 commands.

**D-025 Orchestrator rules live in skills** (build, implements D-016)
`forge-workflow` covers the state machine, `.forge/` layout, modes and gates, delegation, versioning, escalation and budget. `agent-result-contract` covers the JSON result. `gate-summary` covers the gate format. Every command loads `forge-workflow` first.

**D-026 Specialists never talk to the user** (build)
Agents return `status: "blocked"` with structured questions, and the Orchestrator asks the user, or logs assumptions in headless and autopilot runs. Path B discovery is therefore a loop of up to about three rounds between the Orchestrator and the product-manager.

**D-027 Model per agent** (build)

- opus: architect, code-reviewer and security-reviewer (§18).
- sonnet: all other agents.
- The document-analyst uses sonnet, not a fast model: requirement extraction and gap finding need reasoning, and a missed requirement is expensive. Overridable in `.forge/config.json`.

**D-028 QA write limits are enforced in Phase 3** (build)
The brief says QA can't edit source code, but QA must write E2E, contract and performance tests. QA therefore keeps Write and Edit, with path limits stated in its prompt. A global PreToolUse hook that checks the calling agent's identity against per-agent path allow-lists is planned for Phase 3, after the hook input fields are verified.

**D-029 Stack packs ship their own templates** (build)
`create-vite` 9.4 now scaffolds with oxlint and TypeScript 7. The `react-vite` pack ships a full template with TS 6.0 and ESLint, sonarjs and react-hooks, so the §16 gates work (see D-009), rather than patching `create-vite` output that may change. Both packs were scaffolded and checked for real: test, typecheck, lint, build and dependency-cruiser are green. orval generated a typed client and MSW mocks from a sample OpenAPI 3.1 contract, which then typechecked.

**D-030 Live checks run in CI, gated on a secret** (build)
This workspace has no model access, so the Phase 2 "done when" check (`/forge:start` on both paths) runs in `.github/workflows/live-e2e.yml`. It runs headless Claude Code with `--plugin-dir`, a `--max-budget-usd 5` cap per run, and bypassed permissions on the ephemeral runner (the guard hook still blocks dangerous Bash). It is skipped with a notice until the repo has an `ANTHROPIC_API_KEY` Actions secret. `scripts/live/check-start-output.ts`, which has its own unit tests, checks the results.

**D-031 Examples are synthetic and generated** (build)
The PDF and DOCX are built from Markdown sources by `examples/scripts/generate-examples.py` (reportlab and python-docx). Every company and person in them is fictional. The sources contain deliberate gaps and contradictions for gap analysis to find: USD-only vs EU sales, no payment provider, undecided shipping.

## Phase 3: core library (2026-12-03)

**D-032 The path guard hook is built but not enabled** (build)
`hooks/guard-paths.ts` enforces per-agent write allow-lists:

- QA may write only test folders and sprint reports.
- The reviewers may write nothing.
- The writers and designers may write only their own `.forge/` areas.

It reads the calling sub-agent from the hook input field `agent_type`. That field name could not be checked against the current docs this session, because the fetch needed approval while the owner was away. So the hook is unit-tested but **not yet registered** in `hooks/hooks.json`. It will be enabled once the field is verified (the D-028 follow-up).

**D-033 State machine design** (build)
XState v5 (`packages/core/src/state-machine`):

- **Gates** are compound states: `deciding` either auto-passes, following the mode policy in `gates.ts`, or moves to `awaiting`. G6 never auto-passes.
- **Autopilot G5** passes only after a green sprint, and only if budget is left.
- **Cross-cutting states** (BLOCKED, BUDGET_PAUSED, CHANGE_REQUEST) sit outside the main `flow` and return through a deep history state, so a run resumes exactly where it was, including the sprint phase.
- **Review loops** go back to BUILD; the 3rd "changes requested" blocks the run.
- **Spend is always counted.** Only spend inside the main flow pauses the run; outside it, the pause happens on the next spend back in the flow.

`state.json` holds a flat description (state, sprintPhase, sprint, status, pendingGate) plus the persisted XState snapshot. Both are tested through a round trip.

**D-034 YAML artifacts are versioned later** (build)
The artifact store versions Markdown artifacts with front matter. `API_CONTRACT.yaml` is versioned through its `info.version` and will join the store in Phase 6 (contract lock and oasdiff), where its breaking-change rules belong.

**D-035 Ticket ID formats** (build)
The brief's own example uses `EPIC-03`, so IDs accept two or more digits (`EPIC-03`, `BE-012`). New IDs are still written with three digits.

**D-036 Ordering ties** (build)
`planOrder` is a topological sort. Among tickets that become ready at the same time, it orders by priority (P0 first), then by how many tickets each one unblocks, then by ID, so plans are deterministic.

## Phase 4: requirement parsing (2026-12-03)

**D-037 Parser toolchain** (build; verified)

| Format         | Converter                 | Notes                                                                                                                                                                                                                              |
| -------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PDF            | unpdf                     | One `## Page N` section per page, so extracts can cite pages. Empty pages are flagged "read with vision".                                                                                                                          |
| DOCX           | mammoth → HTML → turndown | With the maintained `@joplin/turndown-plugin-gfm` for tables. Word Title and Subtitle styles map to headings.                                                                                                                      |
| XLSX           | jszip + fast-xml-parser   | One table per sheet, shared strings and inline strings supported. **Not SheetJS:** npm `xlsx` is stuck at 0.18.5, which has known CVEs, and its current releases are only on cdn.sheetjs.com, which this environment cannot reach. |
| PPTX           | jszip + fast-xml-parser   | One heading per slide (its title), with the slide text as bullets.                                                                                                                                                                 |
| CSV            | papaparse                 |                                                                                                                                                                                                                                    |
| HTML           | turndown                  |                                                                                                                                                                                                                                    |
| Images         | tesseract.js 7            | English language data from npm (`@tesseract.js-data/eng`), so OCR works offline (the default CDN is blocked here). OCR output always carries a "check with vision" warning.                                                        |
| Markdown, text | Passed through            |                                                                                                                                                                                                                                    |

MarkItDown is optional (`preferMarkItDown`). It uses the `markitdown` CLI when installed and falls back otherwise.

**D-038 How parsing is wired in** (build)
`prepareSources()` and the `sprintforge-parse` bin write `.forge/docs/source/<name>.md` plus `manifest.json`. The document-analyst uses that manifest when it exists, so the CLI and Orchestrator runtime (Phase 5) convert documents before starting the agent. Inside Claude Code without the CLI, the agent's earlier fallbacks still apply (MarkItDown MCP, Read for PDFs and images, mammoth).

**D-039 Phase 4 checks** (build)

- **Deterministic:** golden-content tests convert every example (PDF, DOCX, XLSX, PPTX, PNG and Markdown).
- **Live, gated on the secret:** the `document-analyst` job in `live-e2e.yml` runs the agent on each example. `scripts/live/check-extract.ts` then checks the extract and the gap report. It requires a minimum requirement count, valid IDs and sources, and that the gaps planted in each source are found.

## Phase 5: orchestrator and CLI (2026-12-03)

**D-040 Agent SDK runtime** (build; verified from the installed `@anthropic-ai/claude-agent-sdk` 0.3.334 types)
Each specialist runs as its own `query()`:

- **System prompt:** Claude Code's preset with the agent definition appended (`systemPrompt: {type:'preset', preset:'claude_code', append}`).
- **Tools and model:** the agent's `tools` become `allowedTools`, along with its `disallowedTools` and `model`.
- **Permissions and plugin:** `permissionMode: 'acceptEdits'`, and the plugin is loaded (`plugins: [{type:'local', path}]`), so `forge:*` skills and the guard hooks apply.
- **Budget:** a per-run `maxBudgetUsd` set to the budget that's left.

Cost comes from `total_cost_usd`, and tokens from `modelUsage`. The Orchestrator itself is TypeScript (`Orchestrator` in `packages/orchestrator`), driving the Phase 3 state machine.

**D-041 Gates in the runtime** (build)

- Gates that pause in the current mode ask the `Interaction`: terminal prompts, or headless.
- **Headless runs** (CI, `--yes`) approve only the gates the mode would pause at, and never G6.
- **Auto-passed gates** (for example G2 and G4 in checkpoint mode) still freeze a baseline and log `decision: auto_approved`, so every gate leaves a trace.
- **Unanswered agent questions** become `ASSUMPTIONS.md` entries, and the answers or assumptions are sent back to the agent.
- **Escalation:** invalid agent output is retried twice, then the run goes BLOCKED.
- **Budget:** each run's spend is sent to the machine as USAGE.

**D-042 CLI** (build)
`sprintforge start | resume | approve | status | mode | budget | parse`, built with Commander 15, @clack/prompts 1.9 and picocolors.

- It refuses to run agents without `ANTHROPIC_API_KEY`, or Bedrock or Vertex settings (D-010).
- It finds the plugin through `SPRINTFORGE_PLUGIN_DIR` or the monorepo root. Bundling the plugin into the npm package is a Phase 10 publishing task.

**D-043 Phase 5 checks** (build)

- **Deterministic:** a scripted team of fake agents (`@sprintforge/orchestrator/testing`) writes valid artifacts. Both the pipeline and the CLI then prove that `start --doc <pdf> --mode checkpoint --yes` reaches G4: four baselines, G2 and G4 auto-approved, roadmap approved. Tests also cover supervised pause and resume, autopilot, request changes, questions becoming assumptions, escalation after 3 attempts, and the budget pause.
- **Live, gated on the secret:** the `cli-to-g4` job in `live-e2e.yml` runs the real CLI against the example PDF with a $15 cap.

## Phase 6, part 1: sprint engine (2026-12-03)

**D-044 How the sprint loop runs** (build)
`packages/orchestrator/src/sprint/` runs every phase from §15:

- **PLANNING:** the scrum-master plans; the Orchestrator re-checks the Definition of Ready and marks passing tickets `ready`.
- **CONTRACT_LOCK:** the architect locks the contract; the version and any breaking changes are recorded.
- **BUILD:** one agent per ticket in its own git worktree. Tickets with no open dependencies build in parallel, in waves.
- **INTEGRATION:** frontend tickets switch to the real API.
- **DEV_TEST:** the project's own lint, typecheck, test and build scripts run in each worktree. Failures go back to the author up to twice, then the run goes BLOCKED.
- **PR_REVIEW:** the code-reviewer sees only the diff file, the ticket and the contract. Changes requested go back to BUILD; the 3rd loop blocks.
- **MERGE:** squash-merges in dependency order. A conflict is rolled back with `reset --merge`, never by rewriting history.
- **QA:** P0 or P1 bugs send the sprint back to BUILD.
- **DEMO** and **RETRO:** after the retro, the quality gates are evaluated, the sprint is tagged `sprint-N-end`, and a `sprint-N` baseline is frozen.

Per-sprint working state lives in `.forge/sprints/sprint-N/run.json`, so a sprint can resume.

**D-045 Where the quality-gate evidence comes from** (build)
`evaluateQualityGates` (core) checks the §16 thresholds from config. **A required check that did not run counts as not green**, so autopilot never continues on missing evidence. The evidence comes from:

- dev-test: lint, typecheck and tests
- passing lint: the complexity limits, because the stack packs' ESLint configs enforce them
- the reviewer's tool results: coverage, duplication, architecture, semgrep, gitleaks
- contract lock: breaking changes
- QA: E2E, accessibility, Lighthouse, contract, P0 and P1 bugs

Each sprint writes `quality-gates.md`.

**D-046 Remaining Phase 6 work** (build)
Still to do:

- the tech-writer after each merge (reuse registry and LEARNINGS)
- demo video capture, which the QA agent records with Playwright
- a G5 gate summary with the quality table
- the live done-when check: a React, Express and PostgreSQL monorepo completing 2 real sprints, which needs the `ANTHROPIC_API_KEY` secret

Deterministic proof today: `sprint-engine.test.ts` runs 2 sprints end to end with real git worktrees and merges, plus the review-loop and dev-test escalation cases. The CLI's `--until roadmap` keeps the Phase 5 stop point.

## Phase 6, part 2: sprint engine finished (2026-12-03)

**D-047 Project memory, demo and G5 summary** (build; closes D-046 except the live run)

- **After every merge batch,** the tech-writer runs in `after-merge` mode and updates `REUSE_REGISTRY.md` (and the README if setup changed). Agents read it before building (§15 project memory). The scrum-master's retro keeps `LEARNINGS.md` up to date.
- **DEMO** first has the qa-engineer record the sprint's journeys (`demo-recording` mode: Playwright with video on, saved under `sprint-N/demo/`). The product-manager then writes `demo.md` from that media. The qa-engineer result schema accepts either test results or `{ media }`.
- **The G5 gate summary** now includes the demo and QA links plus the sprint's quality-gate table, so a person approving the sprint sees the evidence.
- **Live check:** the `two-sprints` job in `live-e2e.yml` runs the CLI on an online-store idea (React + Express + PostgreSQL monorepo) in autopilot with a $40 cap, and requires at least 2 `sprint-N-end` tags. It is gated on the `ANTHROPIC_API_KEY` secret.

## Phase 7, part 1: change management (2026-12-03)

**D-048 Change-request engine** (build)

- **Core `ChangeStore`:** `.forge/changes/CR-NNN.md` with front matter (status, classification, target sprint, title, artifact bumps). Allowed transitions are proposed → approved | rejected, and approved → done. Rejected CRs stay on file.
- **Orchestrator `runChangeRequest`, following §13.2:**
  1. START_CR.
  2. The change-manager writes the impact analysis.
  3. Decision: explicit; autopilot approves MINOR and PATCH but **never MAJOR**; otherwise the CR stays proposed until `sprintforge decide`.
  4. To apply:
     - The owning agents revise each bumped artifact, with a changelog entry naming the CR.
     - Tickets whose `builtAgainst` is now older are marked **stale**.
     - The change-manager creates `CH-*` tickets (`changeRequest: CR-NNN`).
     - The scrum-master re-plans.
     - CR_DONE returns to exactly where the run was, through the deep history state.
- **CLI:** `change "<description>" [--decision now|later|reject]`, `decide CR-NNN <now|later|reject>`, `history` (events, baselines and CRs on one timeline), and `diff <artifact> <v1> <v2>` (from git history).

Proof: the deterministic Phase 7 done-when test runs "add a role-based admin area" mid-project:

- The CR is analyzed and auto-approved as MINOR.
- The PRD goes 1.0.0 → 1.1.0 through CR-001, and 3 tickets are marked stale.
- The roadmap is re-planned, and CH-001 is delivered and closed in the next sprint, linked to CR-001 and FR-002.

**D-049 Still to do in Phase 7:** `/forge:rollback` (restore a baseline on a new branch and open a CR) and `/forge:hotfix` (the fast path from the release tag), plus closing a CR as `done` once all its tickets are delivered.

**D-050 Rollback is code, not an agent step.** `rollback(root, target, reason)` in the orchestrator (CLI: `sprintforge rollback <tag|baseline> --reason "<why>"`):

- Resolves a git tag (`sprint-2-end`) or a baseline's recorded commit.
- Refuses a dirty working tree and an empty reason.
- Commits a CR on the current branch recording the target and reason, then creates `rollback/<target>-<date>` and restores every tracked file from the target there (keeping the CR record).
- Never resets, force-pushes or rewrites history; the user returns to their branch and reviews the rollback branch before merging.

`/forge:rollback` now calls this command after the user confirms the reason. `/forge:hotfix` and closing CRs as `done` remain open (D-049).

**D-051 Releases and hotfixes.**

- A new `RELEASE_PREP` state runs before G6: the release-manager (`prepare`) chooses the version, writes notes and runs the checklist; `.forge/release/pending.json` records what G6 will release.
- Approving G6 makes the Orchestrator (not an agent) create the annotated tag `v<version>`, before the gate transition, so a failed tag leaves G6 waiting. It never pushes.
- `sprintforge hotfix "<bug>"` (`/forge:hotfix`) only works in `MAINTENANCE`: it creates `BUG-NNN`, branches `hotfix/BUG-NNN-<slug>` from the latest `v*` tag in a worktree, runs the developer (test first), dev-test with 2 fix attempts, a fresh-context review and a QA smoke run, then has the release-manager write PATCH notes. The version is computed in code (next patch).
- The machine goes `MAINTENANCE → HOTFIX_RELEASE` (G6, never auto-passed). Approving it tags the hotfix branch, merges it back with `--no-ff`, closes the bug and removes the worktree.
- Approved CRs close as `done` when QA passes the last of their tickets (`closeDeliveredChanges`). This finishes Phase 7.

**D-052 Server (Phase 8, part a).** `@sprintforge/server` serves one project folder:

- `RunControl` owns that project's Orchestrator. Every action that calls agents (start, resume, approve, request changes, change requests and decisions) runs in the background and returns `202`; only one runs at a time (others get `409`). The dashboard follows progress through `/api/status` and the event stream.
- The server never auto-approves a gate. "Request changes" at a gate becomes a change request applied now (`approve_now`), and the run comes back to the same gate.
- `GET /api/events/stream` is server-sent events built from `.forge/logs/events.jsonl` (so CLI runs show up too), resumable with `Last-Event-ID`, plus a `status` event when the run status changes.
- Raw files (`/api/files`) are limited to `.forge/` and `docs/`; uploads go to `docs/requirements/` with a cleaned file name.
- `sprintforge serve` listens on 127.0.0.1:4317. It refuses any other host unless `SPRINTFORGE_SERVER_TOKEN` is set, and then every `/api` request needs `Authorization: Bearer <token>` (or `?token=` for the event stream).
- `Orchestrator.requestPause()` stops a run after the current step (new `paused` outcome).
- **Traceability is now computed in code** (`computeTraceability`): requirements from the PRD table (MoSCoW from its Priority column), plus any extra from `REQUIREMENTS_EXTRACT.json`; tickets from their `linkedRequirements`; tests from the qa-engineer's new `data.tests` (`{ id, result, requirements }`, latest sprint wins); demos from sprints with `demo.md`. It is written after the backlog, QA and demo steps. The scrum-master no longer writes `TRACEABILITY.json`.

**D-053 Dashboard (Phase 8, part b).** `@sprintforge/dashboard` has the ten screens of §20.2 (wizard, pipeline, artifacts, board, sprints, change requests, traceability, approval inbox, settings, logs and cost), served by `sprintforge serve`.

- React 19 + TanStack Router (D-007) + TanStack Query. Every query key starts with `forge`; the event stream (`useLiveUpdates`) invalidates them, batched to one refresh per 300 ms, so there is no polling.
- **shadcn/ui:** the shadcn CLI copies components from its registry, which this workspace can't reach. A few shadcn-style primitives (Card, Button, Badge, Table) are written by hand with Tailwind 4. They can be swapped for generated shadcn components later without changing the screens.
- **Swagger/Redoc:** not bundled (Swagger UI is heavy and pulls in its own styles). The API contract is shown as an endpoint table parsed with `yaml`, plus the raw YAML.
- Markdown via `react-markdown` + `remark-gfm` (raw HTML is not rendered); Mermaid is loaded only when a diagram appears, with `securityLevel: 'strict'`. Version diffs are side-by-side with `diff`. Charts are small hand-written SVGs that follow the dataviz guidance: one series per chart, a hairline grid, hover tooltips and a table view. Cost by agent uses ranked horizontal bars so long agent names stay readable.
- Velocity counts a ticket once it reached `done`, even if a later CR marked it `stale`.
- The G6 summary now lists approved CRs and tickets that the release would ship without.
- `sprintforge serve --demo` runs the scripted team (no model calls, dev-test commands skipped) so the dashboard can be tried without an API key. `scripts/e2e/dashboard_e2e.py` (Python Playwright) drives it: wizard → every gate approved from the inbox → a change requested at G6 → all ten screens, failing on any console error or failed request. It passed locally with Chrome; it is not in CI yet.
- Fix: `@sprintforge/server` had the orchestrator in devDependencies (from Phase 8a), so tsup bundled it and its CommonJS parsers, and `sprintforge serve` crashed at start. It is a dependency again.

**D-054 Slack approvals (Phase 8, part c).** `@slack/bolt` 5.1.0 inside `@sprintforge/server` (setup in `docs/slack.md`):

- **Socket Mode by default** (`SLACK_APP_TOKEN`): `sprintforge serve` usually runs on a laptop, where Slack cannot reach an HTTP endpoint. **HTTP mode** (`SLACK_SIGNING_SECRET`) uses a small Bolt receiver mounted on Fastify at `POST /slack/events`. It checks the Slack signature (`isValidSlackRequest`, 5-minute window) and sits outside `/api`, so it does not need the dashboard token.
- Bolt gets its own `authorize` returning the bot token, so it never calls `auth.test` per request (that call is what hung the first test run here).
- When a gate waits, the run controller's gate listener posts a message with Approve / Request changes buttons (plus "Open dashboard"). Approve calls the same `RunControl.approve` as the dashboard. Request changes opens a form whose answer becomes a change request applied now (as in D-052). The buttons are then replaced by who decided.
- `SLACK_APPROVERS` (or `integrations.slack.approvers`) limits who can decide; others get a private refusal. Decisions are logged as `slack:<user>`.
- Sprint summaries: the integration watches the event log for "sprint N green / not green" after RETRO and posts the summary with the sprint's quality-gates table, so autopilot runs (where G5 passes by itself) still report each sprint.
- Tokens come only from the environment; the channel and approvers may also be in `.forge/config.json`.
- Phase 8 "done when": a whole supervised project is approved gate by gate through the API (server test), through the dashboard in a real browser (`scripts/e2e/dashboard_e2e.py`), and from Slack button clicks with signed requests (`slack.test.ts`, G1 → G2 and a change request). A live Slack workspace has not been connected from here.
