# PROJECT BRIEF — "SprintForge": A Multi-Agent Agile Delivery Harness (v2)

> **For Claude Code:** This file is the full specification for the project you are about to build. Read all of it before you write any code. Then follow **Section 21 (Build Plan)** one phase at a time. Stop at the end of each phase so I can review it, unless I tell you to keep going.
> **Stack for this harness:** Node.js (TypeScript) for the orchestrator, CLI and server, and React (TypeScript + Vite) for the dashboard. The harness itself is a **pnpm + Turborepo monorepo**.
> **Tool names in this brief are recommendations.** Before you install or configure any MCP server, CLI or library, check that it exists and find its current install command and config format. If something has been renamed or retired, pick the closest maintained alternative and record it in `docs/DECISIONS.md`.

---

## 1. What we are building

SprintForge is a **harness**: a reusable repository (also shipped as a Claude Code plugin) that turns Claude into a full software delivery team. A user installs it, describes what they want to build, and a **master agent (Orchestrator)** runs **specialist sub-agents** in the same order a real Agile team works:

```
Intake → Discovery/PRD → Tech stack + repo topology → MCP/tool setup → Architecture & design
      → Backlog, traceability & sprint plan
      → [ Sprint loop: Contract lock → Backend ∥ Frontend (parallel) → Integration → Dev test
          → PR review → QA → Demo → Retro → Gate ] × N
      → Release → Maintenance (hotfixes, change requests)
```

The harness is **spec-driven and versioned**. Every phase produces versioned artifacts on disk. Later phases work from those artifacts, never from chat memory. Every change of mind is recorded as a versioned change request. A run can be paused, resumed, rolled back, audited or handed to a person at any point.

### Goals
1. Two intake paths: **(A)** the user has a requirement document, **(B)** the user has only an idea. Plus a mode for **existing codebases**.
2. Recommend the tech stack **and the repository and architecture setup** (single repo, monorepo, several repos, microservices, micro-frontends), with reasons.
3. Recommend and configure the **MCP servers, CLIs and skills** each agent needs.
4. Produce design artifacts: HLD, LLD, ERD, DB schema, API contract, diagrams and ADRs.
5. Create Jira-style tickets, trace every requirement to its tickets, tests and demo, and plan sprints.
6. Run sprints with real engineering discipline: contract-first parallel build, automated quality tools, independent PR review, QA and demo.
7. **Version everything** and handle mid-project changes with impact analysis, re-planning and rollback.
8. Pause for human review after sprints, or run on autopilot, depending on the user's chosen mode.

### Non-goals (v1)
- Deploying to real production cloud accounts. DevOps targets local and preview environments only.
- Replacing a human product owner's final release sign-off.

---

## 2. Key architecture decisions

1. **The Orchestrator is the main session, not a sub-agent.** In Claude Code, sub-agents cannot start other sub-agents. So the master agent is the top-level session, driven by `CLAUDE.md` and `/forge:*` commands, and it calls each specialist through the Task/Agent tool. The Node CLI, server and dashboard run the same logic through the **Claude Agent SDK** (`@anthropic-ai/claude-agent-sdk`) and load the same agent files.
2. **One source of truth for agents.** Every role is defined once in `.claude/agents/<name>.md` (YAML frontmatter plus a system prompt). Never duplicate prompts in TypeScript.
3. **File-based, git-backed state machine.** All project state lives in `.forge/` inside the *target* project. Every state transition is a git commit, so the full history is versioned (see Section 13).
4. **Structured hand-offs.** Each agent returns JSON that matches a Zod schema. Invalid output is retried up to 2 times, then escalated to the user.
5. **Least privilege.** Each agent gets only the tools it needs (Section 8). Reviewer, QA and security agents cannot edit source code.
6. **Independent verification.** Reviewers and QA run with **fresh context**: they get only the diff, the ticket, the standards and the specs, never the author's reasoning.
7. **Stack packs.** Conventions for each framework live in pluggable packs (Section 10), so supporting a new stack means adding a pack, not rewriting agents.
8. **Human gates are first-class** states (`AWAITING_APPROVAL`). Users can approve from the CLI, the dashboard or Slack.

---

## 2a. Tech stack for the harness itself (pinned)

> This is the stack for **SprintForge itself**. Projects that SprintForge builds get their own stack recommended per project (Section 4).

| Area | Choice | Why |
|---|---|---|
| Language / runtime | **TypeScript (strict) on Node.js, current Active LTS (24.x)** | One language across CLI, server and dashboard; the Agent SDK is first-class in TS |
| Monorepo | **pnpm workspaces + Turborepo**; packages built with **tsup** | Fast, cached builds; simple publishing |
| Agent runtime | **Claude Agent SDK** (`@anthropic-ai/claude-agent-sdk`) | Same agents, tools, MCP and hooks model as Claude Code |
| Schemas / validation | **Zod** (shared by core, server and dashboard) | One schema → runtime validation + TS types + JSON Schema for agent output |
| State machine | **XState v5** (with persisted snapshots in `.forge/state.json`) | Sprint phases, parallel build states, gates and CRs are complex; XState makes them explicit, testable and visualizable |
| Storage | **Files in `.forge/` (source of truth, git-versioned) + SQLite** (`better-sqlite3` + **Drizzle ORM**) as a rebuildable query index | Zero-install local use; fast queries for board, traceability and logs. Optional **PostgreSQL** for a hosted team mode (same Drizzle schema) |
| Git / processes | **simple-git** for git and worktrees, **execa** for running CLIs (lint, tests, scanners) | Reliable, typed, cross-platform |
| CLI | **Commander** + **@clack/prompts** (interactive intake), **picocolors** | Light and pleasant interactive prompts |
| Server | **Fastify** + `fastify-type-provider-zod` (+ generated OpenAPI), **SSE** for live events, `@fastify/websocket` where two-way is needed | Fast, typed, good plugin ecosystem |
| Background runs | In-process job runner with persisted state for local use; **BullMQ + Redis** only in the hosted team mode | Avoids a Redis dependency for single users |
| Dashboard | **React 19 + Vite + TypeScript**, **Tailwind CSS v4 + shadcn/ui**, **TanStack Query** (server state), **TanStack Router** (type-safe routes), **Zustand** (small UI state) | Modern, typed, fast to build |
| Dashboard extras | `react-markdown` + **mermaid** (docs and diagrams), **Monaco DiffEditor** (version diffs), **dnd-kit** (Kanban), **Recharts** (burndown/velocity), **Redoc** (API contract), **react-hook-form + Zod** (wizard forms) | Covers every screen in Section 20.2 |
| Slack | **@slack/bolt** | Interactive approval buttons |
| Document parsing | Node-first: **unpdf**, **mammoth**, **SheetJS**, **tesseract.js**, Claude vision. **MarkItDown** optional through its MCP server / `uvx` when Python is available | Keeps the default install Node-only; MarkItDown improves fidelity when present |
| Logging | **pino** (JSON logs, also written to `.forge/logs/`) | Fast, structured |
| Testing | **Vitest** (unit/integration), **Playwright** (dashboard E2E), **MSW** (API mocks), Testcontainers (Postgres mode) | Same tools the harness recommends to users |
| Lint / format | **ESLint flat config + typescript-eslint + eslint-plugin-sonarjs**, **Prettier**, husky + lint-staged | Matches the quality gates the harness enforces |
| Releases | **Changesets**; publish the CLI to npm (`npx sprintforge`) and the agents/commands/skills as a **Claude Code plugin** | Two install routes: plugin or CLI |
| Container | Optional **Docker** image for server + dashboard (hosted team mode) | Easy self-hosting |

---

## 3. Phase 0 — Intake

The Orchestrator asks these questions one short group at a time, using multiple choice where possible:

1. **What do you want to build?** (one-line summary)
2. **What do you have?** (A) a requirement doc (PRD, BRD, SRS, brief, user stories, spreadsheet, slides, wireframes); upload it or give a path or URL. (B) Only an idea.
3. **New project or existing codebase?** For an existing one, give the repo path or URL; the **codebase-analyst** runs first (Section 3.3).
4. **Delivery mode:** *Supervised* (pause after every sprint, the default), *Checkpoint* (pause only at the PRD, architecture and release gates), or *Autopilot* (stop only on failures, blocking questions or budget limits).
5. **Constraints:** deadline or number of sprints, sprint capacity, team or stack preferences, hosting and budget limits, compliance needs (GDPR, HIPAA, PCI), and an **AI cost budget** for the run.
6. **Available integrations:** Figma, Jira/Linear, GitHub/GitLab, an existing database, Slack, Confluence/Notion.

Save the answers to `.forge/intake.json` (versioned).

### 3.1 Path A — Requirement document provided
1. The **document-analyst** converts the document to Markdown using the parser toolchain (Section 8). It extracts features, actors, NFRs, constraints, acceptance criteria and any embedded diagrams or tables (images are read with vision).
2. It writes `REQUIREMENTS_EXTRACT.json` (each requirement with a stable ID and a reference to where it came from: file, page, section) and `GAP_REPORT.md` (missing items, contradictions, unclear acceptance criteria).
3. The Orchestrator asks the user only the blocking questions (at most about 10, grouped).
4. The **product-manager** writes `PRD.md` (v1.0) from the template.

### 3.2 Path B — Idea only
1. The **product-manager** runs a discovery interview: problem, users and personas, core journeys, MoSCoW features, platforms, auth and roles, data and integrations, scale, monetization, reference products.
2. PM proposes an MVP scope and a future scope, gets confirmation, and writes `PRD.md` (v1.0). **Both paths merge here.**

### 3.3 Existing codebase mode
The **codebase-analyst** reverse-engineers the current system before any planning: architecture overview, module map, ERD from the live schema or ORM models, API inventory (it generates OpenAPI if none exists), coding conventions in use, test coverage, tech debt hotspots, and a list of reusable components. It writes `.forge/docs/as-is/`. Later agents **follow the existing conventions** rather than the stack-pack defaults, unless the user approves a change through an ADR.

**Gate G1: PRD approval.**

---

## 4. Phase 1 — Tech stack recommendation

The **solution-architect** proposes 2 or 3 options for each layer, with pros and cons and a recommended pick, and never a fixed default:

| Layer | Options to weigh |
|---|---|
| Frontend | React (+ Next.js), Angular, Vue/Nuxt, Svelte/SvelteKit; mobile: React Native/Expo, Flutter |
| UI kit | Tailwind + shadcn/ui, MUI, Ant Design, Angular Material, Chakra |
| State and data | TanStack Query, Redux Toolkit, Zustand, NgRx, Signals |
| Backend | Node.js (NestJS / Express / Fastify), Python (FastAPI / Django), Java (Spring Boot), Go (Gin/Fiber), .NET |
| API style | REST + OpenAPI, GraphQL, tRPC, gRPC (internal services) |
| Database | SQL (PostgreSQL, MySQL) or NoSQL (MongoDB, DynamoDB), plus Redis cache, search (OpenSearch/Meilisearch), vector DB (pgvector, Qdrant) for AI features |
| ORM / migrations | Prisma, Drizzle, TypeORM, SQLAlchemy + Alembic, Flyway/Liquibase |
| Auth | Own JWT/session, Auth0, Clerk, Keycloak, Cognito, Firebase Auth |
| Messaging / jobs | BullMQ, RabbitMQ, Kafka, SQS/SNS, NATS |
| Infra / CI | Docker, docker-compose, Kubernetes + Helm, Vercel/Netlify/Render, AWS/GCP/Azure, Terraform; GitHub Actions / GitLab CI |
| Observability | Pino/structured logs, OpenTelemetry, Sentry, Prometheus + Grafana |
| Testing | Vitest/Jest, RTL, Supertest, Testcontainers, Playwright, k6, Stryker |

**Scoring criteria:** data shape (relational or document), consistency needs, scale and traffic, real-time needs, team familiarity, ecosystem maturity, hosting cost, time to market, compliance.

Outputs: `TECH_STACK.md` and one ADR per major choice.

---

## 5. Phase 1b — Repository and architecture setup

The architect also recommends **how the code is organized and deployed**. It scores each option against the project and records the choice in an ADR.

### 5.1 Repository setup
| Option | When to recommend | How the harness supports it |
|---|---|---|
| **Single repo, single app** | Small projects, prototypes | One `repo` in the workspace |
| **Monorepo** (pnpm + Turborepo, or Nx) | **Default for most projects.** Shared types and contracts, one CI, atomic changes across FE and BE | `apps/web`, `apps/api`, `packages/contracts`, `packages/ui`, `packages/config` |
| **Several repos** (separate GitHub repos for FE, BE and infra) | Separate teams or ownership, separate release cycles, client requires it | The workspace registers several repos; the API contract is published as a versioned package (`@org/contracts`); DevOps creates the repos through the GitHub MCP or `gh` |
| **Hybrid** | A monorepo per domain plus a shared contracts repo | Combines the above |

### 5.2 Application architecture
| Option | When to recommend | Notes |
|---|---|---|
| **Modular monolith** | **Default for MVPs.** Clear module boundaries, one deployable | Enforce boundaries with dependency-cruiser or Nx module rules; easy to split later |
| **Microservices** | Several independent domains, independent scaling or deploys, several teams | One service per bounded context, database per service, API gateway, async events (Kafka/RabbitMQ/NATS), service template, contract tests between services, distributed tracing |
| **Micro-frontends** | Several teams own separate UI areas, independent UI deploys, mixed frameworks | Shell app plus remotes through Module Federation (Webpack/Rspack or Vite plugin) or single-spa; shared design system package; versioned shared dependencies |
| **Serverless** | Spiky traffic, event-driven work, small ops team | Lambda/Cloud Functions, IaC required |

**Guardrail:** the architect must warn against microservices or micro-frontends for small MVPs, and must justify them in an ADR covering the cost (ops overhead, latency, data consistency, testing complexity).

### 5.3 What changes in the harness with each choice
- Tickets carry a `repo` and `service` field. The Scrum Master plans per service or app.
- DevOps scaffolds from the matching **architecture skill** (Section 9) and creates one CI pipeline per deployable.
- QA adds **contract tests between services** (Pact) and cross-repo E2E tests.
- The versioning system (Section 13) tracks each repo's version and the contract version it depends on.

**Gate G2: Stack and repo setup approval.**

---

## 6. Phase 2 — MCP, tool and skill setup

Based on the PRD, stack and repo setup, the Orchestrator:
1. Recommends which **MCP servers** to connect (Section 8 lists them per agent) and why each one helps.
2. Selects the **stack packs** and **skills** to enable (Sections 9–10).
3. Writes `.mcp.json` (secrets in env vars only, never committed) and `.forge/toolchain.json`.
4. Runs a **health check** for every MCP server and CLI and reports which are ready, missing or misconfigured, with fix instructions.

If a Figma file exists, it is the visual source of truth for frontend work. Otherwise the **ui-ux-designer** creates a lightweight design system and wireframes.

---

## 7. Phase 3 — Architecture and design artifacts

Saved in `.forge/docs/design/`. All diagrams are **Mermaid**, rendered to SVG with `@mermaid-js/mermaid-cli` for the dashboard and exports.

- `HLD.md`: C4 context and container views, deployment view, cross-cutting concerns (auth, logging, errors, caching, security, observability).
- `LLD/<module>.md`: module internals and folder structure.
- `ERD.md` + `DB_SCHEMA.md` + migration-ready schema (Prisma, SQL DDL, Mongoose, and so on), with indexes, constraints and a seed plan. **Seed and test data are always synthetic; never use real personal data.**
- `API_CONTRACT.yaml`: **OpenAPI 3.1** (or GraphQL SDL / proto files), the binding contract.
- `SEQUENCE/*.md`, `USER_FLOWS.md`, `THREAT_MODEL.md` (STRIDE).
- `NFR.md`: performance targets, OWASP Top 10 checklist, WCAG 2.1 AA, browser support.
- `CODING_STANDARDS.md`: generated from the selected stack pack.
- `RISKS.md`: risk register with likelihood, impact, mitigation and owner.

**Gate G3: Architecture approval.**

---

## 8. Agent roster, with tools, MCP servers and skills

Each agent is defined in `.claude/agents/<name>.md` with: role, inputs, outputs, JSON result schema, definition of done, allowed tools, and the skills it must load.

| Agent | Responsibility | MCP servers | CLIs / libraries | Skills |
|---|---|---|---|---|
| **orchestrator** (main session) | State machine, starting agents, gates, user conversation | all configured | `forge` CLI, git | `forge-workflow`, `gate-summary` |
| **document-analyst** | Parse any requirement format, extract requirements, gap report | Google Drive, Notion, Confluence, SharePoint/OneDrive | **MarkItDown** (PDF/DOCX/PPTX/XLSX/HTML → Markdown), `unpdf`/`pdfjs-dist`, `mammoth` (DOCX), SheetJS (XLSX/CSV), `tesseract.js` (OCR for scans), Claude vision for diagrams and screenshots | `requirement-extraction`, `gap-analysis` |
| **product-manager** | Discovery, PRD, stories, acceptance criteria, priorities, demo acceptance | Notion/Confluence (publish PRD), Slack | — | `prd-writing`, `user-stories-invest`, `moscow-prioritization`, `acceptance-criteria-gherkin` |
| **codebase-analyst** (existing codebases) | Documents the current system, conventions, tech debt | GitHub/GitLab, DB MCP (read-only) | `ast-grep`, `dependency-cruiser`, `madge`, `cloc`, `prisma db pull` / schema introspection | `codebase-mapping`, `reverse-engineer-erd` |
| **solution-architect** (technical manager) | Stack, repo setup, HLD/LLD, ADRs, NFRs, standards | Context7 (library docs), web search | mermaid-cli, Structurizr (C4, optional) | `stack-selection`, `repo-topology`, `c4-modeling`, `adr-writing`, architecture skills (Section 9) |
| **database-designer** | ERD, schema, migrations, indexing | Postgres / MySQL / MongoDB MCP (dev DB, read-only by default) | Prisma/Drizzle, DBML, Atlas/Flyway | `postgres-modeling`, `mongodb-modeling`, `migration-safety` |
| **ui-ux-designer** | Screen inventory, design tokens, Figma mapping or wireframes | **Figma MCP**, shadcn registry MCP (if using shadcn) | Style Dictionary (tokens), Storybook | `design-system`, `accessibility-wcag`, `figma-to-code` |
| **scrum-master / team-lead** | Epics, tickets, estimates, dependency graph, sprints, assignment, velocity, burndown | Jira / Linear / GitHub Issues MCP, Slack | `gh` CLI | `ticket-breakdown`, `estimation`, `sprint-planning`, `definition-of-ready` |
| **change-manager** | Change requests: impact analysis, re-planning, version bumps (Section 13) | Jira/Linear, Slack | git | `impact-analysis`, `semantic-versioning` |
| **backend-developer** | APIs, services, migrations, unit and integration tests, keeps to the contract | Context7, DB MCP (dev), GitHub | Docker, Testcontainers, Vitest/Jest, Supertest, Zod, openapi-generator | Stack-pack skills (e.g. `nestjs`, `express`, `fastapi`, `spring-boot`), `rest-api-design`, `clean-architecture`, `error-handling`, `observability` |
| **frontend-developer** | UI, API integration, component tests | **Figma MCP**, **Playwright MCP**, **Chrome DevTools MCP**, Context7 | `orval` or `openapi-typescript` (typed client), MSW (mocks), Storybook, RTL | Stack-pack skills (e.g. `react`, `nextjs`, `angular`), `state-management`, `forms-validation`, `micro-frontends` (if chosen) |
| **devops-engineer** | Repo scaffold, Docker, CI, environments, preview deploys, IaC, monitoring setup | GitHub/GitLab MCP, cloud provider MCPs (optional) | Docker, docker-compose, `act` (run GitHub Actions locally), Terraform, kubectl/Helm, Trivy | `docker-best-practices`, `github-actions`, `terraform`, `k8s-helm`, `monorepo-turborepo`, `preview-environments` |
| **code-reviewer** | Independent PR review with fresh context | GitHub MCP (PR comments), SonarQube MCP (optional) | ESLint + `eslint-plugin-sonarjs`, Prettier, `tsc`, **jscpd** (duplicate code), **dependency-cruiser** (architecture rules), Semgrep | `pr-review-checklist`, per-language review skills, `reuse-registry-check` |
| **qa-engineer** | Test plan from acceptance criteria, E2E, visual, a11y, contract and performance checks, bug tickets | **Playwright MCP**, Chrome DevTools MCP, Figma MCP (visual compare) | Playwright (traces and video), **axe-core**, **Lighthouse CI**, **Schemathesis** (API vs contract), **Pact** (service contracts), k6, **Stryker** (mutation testing), pixelmatch | `test-plan`, `e2e-playwright`, `visual-regression`, `exploratory-testing`, `bug-report` |
| **security-reviewer** | OWASP checks, dependency and secret scanning, threat model review | GitHub (code scanning alerts) | **Semgrep**, **gitleaks**, `npm audit` / **osv-scanner**, Trivy, OWASP ZAP baseline | `owasp-top10`, `threat-modeling-stride`, `auth-security` |
| **release-manager** | Versioning, changelog, release notes, tags, rollback | GitHub (releases) | changesets or release-please / semantic-release | `semantic-versioning`, `release-notes` |
| **tech-writer** | README, runbook, API docs, user guide | Notion/Confluence (optional) | TypeDoc, Redoc, mermaid-cli | `docs-writing`, `runbook` |

**Escalation rule:** an agent that hits a blocking ambiguity returns `status: "blocked"` with a specific question. Supervised and Checkpoint modes ask the user. Autopilot makes a documented assumption and logs it in `.forge/ASSUMPTIONS.md`.

---

## 9. Skills library (`.claude/skills/`)

Skills are short, focused instruction folders (`SKILL.md` plus examples and scripts) that agents load when needed. Organize them like this:

```
.claude/skills/
├── process/        prd-writing, user-stories-invest, acceptance-criteria-gherkin, ticket-breakdown,
│                   estimation, sprint-planning, definition-of-ready, impact-analysis, retro
├── design/         c4-modeling, adr-writing, stack-selection, repo-topology, threat-modeling-stride,
│                   postgres-modeling, mongodb-modeling, migration-safety, rest-api-design, graphql-design
├── architecture/   modular-monolith, clean-architecture, hexagonal, ddd, cqrs-event-sourcing,
│                   event-driven, microservices, micro-frontends, serverless
├── languages/      typescript, javascript, python, java, go, csharp   (idioms, strictness, error handling)
├── quality/        pr-review-checklist, reuse-registry-check, test-plan, e2e-playwright,
│                   visual-regression, accessibility-wcag, performance-budget, owasp-top10
└── ops/            docker-best-practices, github-actions, terraform, k8s-helm, monorepo-turborepo,
                    observability, preview-environments, semantic-versioning, release-notes
```

Each skill states **when to use it**, the rules, a short good and bad example, and (where useful) a script, such as a scaffold generator or a checker.

---

## 10. Stack packs (`stack-packs/`)

A stack pack holds everything specific to one framework, so agents stay generic:

```
stack-packs/<pack-name>/            e.g. react-vite, nextjs, angular, vue, nestjs, express, fastapi, spring-boot, go-gin
├── pack.yaml                       name, language, versions, compatible packs, required tools
├── scaffold/                       project template or generator script
├── config/                         eslint, prettier, tsconfig, test config, dependency-cruiser rules
├── skills/                         framework skills (component patterns, module structure, testing)
├── review-rules.md                 framework-specific review checklist additions
└── CODING_STANDARDS.partial.md     merged into the project's CODING_STANDARDS.md
```

**v1 packs:** `react-vite`, `nextjs`, `express`, `nestjs`. Others come later. The architect may only recommend stacks that have a pack, or must flag "no pack yet; generic rules will apply."

---

## 11. Artifact templates and schemas

Templates are in `templates/`, and Zod schemas are in `packages/core/src/schemas/`.

**PRD sections:** Overview, Problem, Goals and metrics, Personas, Scope (MVP / Later / Out), Functional requirements (FR-001 …), User stories with Given/When/Then criteria, NFRs, Integrations, Assumptions, Risks, Open questions, **Version history**.

**Ticket schema:**
```json
{
  "id": "BE-012",
  "type": "story | task | bug | spike | chore | change",
  "epic": "EPIC-03",
  "title": "Create POST /orders endpoint",
  "description": "...",
  "acceptanceCriteria": ["Given ... When ... Then ..."],
  "linkedRequirements": ["FR-014"],
  "builtAgainst": { "prd": "1.2.0", "apiContract": "1.1.0", "dbSchema": "1.0.3" },
  "repo": "api", "service": "orders",
  "assignee": "backend-developer | frontend-developer | devops-engineer | qa-engineer",
  "storyPoints": 3, "actualEffort": null,
  "priority": "P0 | P1 | P2",
  "sprint": 2,
  "dependsOn": ["DB-004"],
  "status": "todo | ready | in_progress | in_review | changes_requested | dev_tested | in_qa | done | blocked | stale",
  "branch": "feat/BE-012-create-order", "worktree": ".forge/worktrees/BE-012", "prUrl": null,
  "changeRequest": null,
  "history": []
}
```
Tickets live in `.forge/tickets/` as JSON. Optional sync adapters mirror them to Jira, Linear or GitHub Issues.

**Definition of Ready:** a ticket can enter a sprint only when it has acceptance criteria, a linked requirement, the design and API contract it needs, and no unresolved blocking dependencies.

---

## 12. Requirements traceability

`.forge/TRACEABILITY.json` (rendered as `TRACEABILITY.md` and as a dashboard view) links:

```
Requirement (FR-014) → Stories/tickets → PRs → Tests (unit / integration / E2E IDs) → QA result → Demo (sprint N)
```

- Updated automatically when tickets, PRs, tests and QA reports change.
- The Scrum Master flags requirements that no ticket covers. QA flags acceptance criteria that no test covers.
- **The release gate blocks** if any MVP requirement has no passing test.

---

## 13. Versioning and change management

People change their minds, and the harness should expect it. **Every artifact and every decision is versioned, and every change is traceable.**

### 13.1 What is versioned
| Item | Versioning | Where |
|---|---|---|
| PRD, TECH_STACK, HLD/LLD, ERD, DB schema, API contract, UI spec, coding standards | **Semantic version per artifact**: MAJOR = breaking/scope change, MINOR = additive, PATCH = clarification. Version and changelog stored in front matter | `.forge/docs/**` |
| API contract | Semver plus a **breaking-change check** (oasdiff or openapi-diff) on every change | `API_CONTRACT.yaml` |
| DB schema | Forward-only migrations with matching down/rollback scripts where the tool supports them | migrations folder |
| Decisions | ADRs are never edited after acceptance; a new ADR **supersedes** an old one | `.forge/docs/adr/` |
| Tickets | Full history log; `builtAgainst` records the artifact versions used | `.forge/tickets/` |
| Code | Git; **tag at the end of each sprint** (`sprint-3-end`); app releases use semver tags | repo(s) |
| Harness state | Every state transition is a git commit in `.forge/` with a structured message | `.forge/` |

**Baselines:** at each approval gate, the approved versions of all artifacts are frozen as a named baseline, e.g. `baseline/sprint-2` = PRD 1.2.0 + API 1.1.0 + DB 1.0.3. The demo and release notes reference the baseline.

### 13.2 Change request (CR) flow — `/forge:change`
1. The user describes the change in chat, the dashboard or Slack. The **change-manager** creates `CR-007` in `.forge/changes/`.
2. **Impact analysis:** affected requirements, artifacts (with the version bump each needs), tickets (not started / in progress / done), services or repos, the database (migration needed?), the API (breaking?), tests, estimated effort, effect on the sprint plan and deadline, and risks.
3. The user chooses: **Approve now** / **Approve for a later sprint** / **Reject** / **Modify**. (Autopilot never approves MAJOR scope changes on its own.)
4. When approved: agents update the artifacts with version bumps and changelog entries. Tickets built against older versions are marked **`stale`** and re-evaluated. New or changed tickets are created with `changeRequest: "CR-007"`. The Scrum Master re-plans and shows a before/after roadmap diff.
5. Everything is linked: CR → artifact versions → tickets → PRs → tests.

### 13.3 Compare and roll back
- `/forge:diff <artifact> <v1> <v2>` and the dashboard show side-by-side diffs of any artifact, including rendered diagram diffs.
- `/forge:history` shows the timeline of versions, CRs, gates and baselines.
- `/forge:rollback <sprint-tag | baseline>` restores the code and artifacts to a previous baseline on a new branch (it never rewrites history). It also creates a CR that records why.

---

## 14. Sprint planning

- **Sprint 0 (Foundation):** repo(s) per the chosen setup, tooling, lint/format/typecheck, CI, Docker/compose, DB and migrations, auth skeleton, design tokens, base layout, **logging, health checks, error tracking and OpenTelemetry hooks**, preview environment.
- Order the remaining work by **priority × dependency graph** (topological sort), and respect the Definition of Ready.
- Each sprint delivers a demoable vertical slice with a sprint goal.
- Capacity is configurable (default about 20 points). After Sprint 1, capacity is **calibrated from real velocity** (estimated vs. actual effort).
- Outputs: `.forge/sprints/ROADMAP.md` with a Mermaid Gantt chart, plus a risk review.

**Gate G4: Backlog and roadmap approval.**

---

## 15. Sprint execution loop

```
1. Planning          Scrum Master confirms the goal and tickets (all "ready"); writes sprints/sprint-N/plan.md
2. Contract lock     Architect freezes the API contract version for the sprint (breaking-change check passes)
3. Parallel build    Backend and frontend agents work AT THE SAME TIME, each ticket in its own git worktree:
                     - backend implements real endpoints + tests
                     - frontend builds against a mock server generated from the contract (MSW / Prism)
                     (Config option `buildOrder: "parallel" | "backend-first"`; default parallel)
4. Integration       Frontend switches from mocks to the real API; Schemathesis checks the backend against the contract;
                     Pact checks service-to-service contracts (microservices)
5. Dev testing       Author runs: lint, format, typecheck, unit + integration tests, build; fixes failures
6. PR review         code-reviewer (fresh context, different agent) + automated tools (Section 16).
                     Changes requested → back to the author (max 3 loops, then escalate)
7. Merge             Squash-merge after approval + green CI; update traceability
8. QA                qa-engineer on the preview environment: test plan, E2E, visual compare with Figma, a11y (axe),
                     Lighthouse, exploratory; bug tickets; P0/P1 fixed this sprint
9. Demo              PM writes demo.md with a recorded Playwright video/GIF, screenshots, how to run it,
                     acceptance-criteria status per story, and the preview URL
10. Retro            Scrum Master writes retro.md and adds lessons to .forge/LEARNINGS.md; updates velocity
11. Tag + baseline   Tag sprint-N-end, freeze the baseline
12. Gate G5          Supervised: user reviews (in the dashboard or Slack) → Approve / Request changes (creates a CR) / Re-plan
                     Autopilot: continue only if all quality gates are green and the budget allows
```

**Project memory:** agents read `.forge/LEARNINGS.md` and `.forge/REUSE_REGISTRY.md` (existing components, hooks, services and utils, kept up to date by the tech-writer after each merge) before starting work.

---

## 16. Quality gates (automated plus review)

| Check | Tool | Default threshold |
|---|---|---|
| Lint / format / types | ESLint, Prettier, tsc (or the language equivalent) | 0 errors |
| Cognitive / cyclomatic complexity | eslint-plugin-sonarjs | ≤ 15 / ≤ 10 per function |
| Duplicate code | jscpd | ≤ 3% |
| Architecture boundaries | dependency-cruiser / Nx rules | 0 violations |
| Unit + integration tests | Vitest/Jest + Testcontainers | all pass |
| Coverage on changed files | c8/istanbul | ≥ 80% |
| Mutation score (core logic) | Stryker | ≥ 60% |
| API matches contract | Schemathesis / oasdiff | 0 failures, no unapproved breaking changes |
| E2E smoke | Playwright | all pass |
| Accessibility | axe-core | 0 serious/critical |
| Performance | Lighthouse CI | ≥ 85 performance score (configurable) |
| Security | Semgrep, gitleaks, osv-scanner/npm audit, Trivy | 0 high/critical, 0 secrets |
| Open bugs | ticket store | 0 open P0/P1 |
| Review | code-reviewer | approved, no blocker/major findings |

**PR review checklist** (in addition to the tools above): follows `CODING_STANDARDS.md`; **reuses existing code** (the reviewer must check the reuse registry and search the codebase); no `any` without a justification comment; input validation; proper error handling; authorization checks; no hard-coded config; tests meaningfully cover the acceptance criteria; files under about 300 lines; no dead code or stray logs; Conventional Commits; PR links its ticket and requirement. Findings are graded `blocker / major / minor / nit`.

All thresholds are configurable in `.forge/config.json`.

---

## 17. Release and maintenance

**Release:** security review, final regression, performance smoke (k6, optional), traceability check (every MVP requirement has a passing test), README, runbook, `CHANGELOG.md` and release notes (generated by changesets or release-please), semver tag. **Gate G6: Release sign-off** always requires a person.

**Maintenance mode** (after release):
- `/forge:hotfix <bug>`: fast path (bug ticket → fix branch from the release tag → tests → review → QA smoke → patch release), with no sprint planning.
- New features go through the change-request flow and the next sprint.

---

## 18. Cost control and model selection

- **Model per agent**, configurable in each agent's frontmatter and overridable in `.forge/config.json`. Default: the strongest model for the architect, code-reviewer and security-reviewer; a balanced model for developers and the PM; a fast, cheap model for parsing, formatting and status summaries.
- **Budgets:** a total token/cost budget per run and per sprint. Warn at 80%; at 100%, pause and ask (in every mode, including Autopilot).
- Usage is logged per agent, ticket and sprint in `.forge/logs/usage.jsonl` and shown in the dashboard.

---

## 19. The harness repository

```
sprintforge/
├── CLAUDE.md                        # Orchestrator rules: workflow, state machine, gates, versioning, conventions
├── PROJECT_BRIEF.md                 # this file
├── .claude-plugin/plugin.json       # packaged as a Claude Code plugin (agents, commands, skills, hooks)
├── .claude/
│   ├── settings.json                # permissions, hooks, env
│   ├── agents/                      # one .md per agent (Section 8)
│   ├── commands/                    # /forge:* commands (below)
│   ├── skills/                      # Section 9
│   └── hooks/                       # hook scripts
├── stack-packs/                     # Section 10
├── templates/                       # PRD, HLD, ADR, ticket, CR, sprint plan, demo, retro, QA, PR review, release notes
├── .mcp.json.example                # Figma, GitHub, Jira, Linear, Playwright, Chrome DevTools, Postgres, Context7, Slack, Notion
├── packages/
│   ├── core/                        # schemas, state machine, artifact store with versioning, ticket store,
│   │                                #   traceability, CR engine, agent loader, event + usage logger
│   ├── orchestrator/                # pipeline via @anthropic-ai/claude-agent-sdk; worktree manager; parallel runs
│   ├── parsers/                     # requirement-document → Markdown pipeline (Section 8 toolchain)
│   ├── cli/                         # `forge` CLI
│   ├── server/                      # Node API (Fastify) + SSE/WebSocket + Slack approval webhook
│   └── dashboard/                   # React + Vite + TS dashboard
├── evals/                           # harness test suite (Section 20.3)
├── examples/                        # sample requirement docs (PDF, DOCX, MD) + sample idea prompts
└── package.json / turbo.json        # pnpm workspaces + Turborepo; eslint, prettier, vitest
```

### Slash commands
| Command | Purpose |
|---|---|
| `/forge:start` | Start intake |
| `/forge:status` | Phase, sprint, board, blockers, budget |
| `/forge:resume` | Resume from saved state |
| `/forge:plan` | (Re)generate backlog and roadmap |
| `/forge:sprint [n]` | Run or continue sprint *n* |
| `/forge:review [pr]` | Run code review on a PR or branch |
| `/forge:qa [n]` | Run QA for sprint *n* |
| `/forge:demo [n]` | Generate the sprint demo |
| `/forge:change "<description>"` | Create a change request with impact analysis |
| `/forge:history` | Timeline of versions, CRs, gates, baselines |
| `/forge:diff <artifact> <v1> <v2>` | Compare artifact versions |
| `/forge:rollback <tag\|baseline>` | Restore a previous baseline on a new branch |
| `/forge:hotfix "<bug>"` | Fast-path fix after release |
| `/forge:trace [FR-id]` | Show traceability for one or all requirements |
| `/forge:mode <supervised\|checkpoint\|autopilot>` | Change delivery mode |
| `/forge:mcp` | Recommend, configure and health-check MCP servers and tools |
| `/forge:budget` | Show and set cost budgets |

### Hooks
- **PostToolUse (Edit/Write):** format and lint the changed file; feed failures back to the agent.
- **PreToolUse (Bash):** block dangerous commands (`rm -rf /`, force-push to main, production deploys, reading `.env` secrets).
- **SubagentStop / Stop:** validate the agent's JSON against its schema, update state, tickets and traceability, commit `.forge/` changes, and record usage.
- **Generated projects:** husky + lint-staged pre-commit (lint, format, typecheck, gitleaks).

### State machine
`INTAKE → (CODEBASE_ANALYSIS) → DISCOVERY → PRD_REVIEW → STACK_PROPOSAL → STACK_REVIEW → TOOL_SETUP → ARCHITECTURE → ARCH_REVIEW → BACKLOG → ROADMAP_REVIEW → SPRINT(n){PLANNING, CONTRACT_LOCK, BUILD, INTEGRATION, DEV_TEST, PR_REVIEW, QA, DEMO, RETRO, SPRINT_REVIEW} → RELEASE → MAINTENANCE`, plus the cross-cutting states `CHANGE_REQUEST`, `BLOCKED`, `AWAITING_APPROVAL` and `BUDGET_PAUSED`. Every transition is logged to `.forge/logs/events.jsonl` and committed.

---

## 20. Dashboard, server, notifications and harness evals

### 20.1 Server (`packages/server`)
REST + SSE/WebSocket over `core` and `orchestrator`: projects, state, artifacts (with versions and diffs), tickets, sprints, change requests, approvals, traceability, usage, run control (start, pause, resume, mode), and a live event stream. Includes a **Slack integration**: gate notifications with Approve / Request changes buttons, and sprint summaries.

### 20.2 Dashboard (`packages/dashboard`)
React + Vite + TypeScript + Tailwind + shadcn/ui, TanStack Query, React Router. Screens:
1. **New project wizard**: intake, doc upload, mode, budget.
2. **Pipeline view**: live phase timeline and agent activity (including parallel worktrees).
3. **Artifacts**: Markdown and Mermaid viewer, Swagger/Redoc, **version history and side-by-side diff**.
4. **Kanban board**: by sprint, assignee, repo/service; stale tickets highlighted.
5. **Sprint page**: plan, burndown, velocity, PRs with review reports, QA report, demo video, retro.
6. **Change requests**: list, impact analysis, approve/reject, before/after roadmap.
7. **Traceability matrix**: requirements × tickets × tests × status, with coverage gaps highlighted.
8. **Approval inbox**: all pending gates.
9. **Settings**: mode, capacity, thresholds, models per agent, budgets, MCP and tool health, stack packs, repo setup.
10. **Logs and cost**: events and usage per agent and sprint.

### 20.3 Harness evals (`evals/`)
A test suite that checks the **harness itself**, so prompt and agent changes can be measured:
- 3–5 golden projects: a todo app (idea path), an online store (requirement-doc path, PDF), an admin dashboard (DOCX), an existing-codebase case, and one microservices case.
- Metrics: requirement coverage, quality-gate pass rate, review loops per PR, bugs found by QA, human interventions, cost, time.
- `pnpm eval` runs the suite and compares the results with the last baseline. Run it before merging any change to agents, skills or packs.

---

## 21. Build plan for Claude Code

At the end of each phase: run lint, typecheck and tests, update `README.md`, commit with a Conventional Commit message, and give me a short summary plus how to try it.

**Phase 1: Harness skeleton.** pnpm + Turborepo monorepo, TS strict, ESLint (sonarjs), Prettier, Vitest, husky, `CLAUDE.md`, `.claude/settings.json` with hooks, `.mcp.json.example`, plugin manifest.
*Done when:* `pnpm lint && pnpm typecheck && pnpm test` pass.

**Phase 2: Agents, commands, templates, skills (v1 set).** All agent files, all commands, all templates, the process/design/quality skills, and the `react-vite` + `express` stack packs.
*Done when:* `/forge:start` in Claude Code produces `intake.json` and a versioned `PRD.md` for both paths using `examples/`.

**Phase 3: Core library.** Schemas, state machine, **versioned artifact store** (semver, front-matter changelog, git commits, baselines), ticket store, traceability engine, agent loader, event and usage logger.
*Done when:* unit tests cover all transitions, version bumps, baseline freezes and schema retry/escalation.

**Phase 4: Requirement parsing.** `packages/parsers` with the document toolchain (PDF, DOCX, XLSX, PPTX, images with OCR/vision) and the document-analyst flow.
*Done when:* every sample doc in `examples/` produces a correct extract and gap report.

**Phase 5: Orchestrator and CLI.** Agent SDK pipeline, gates, modes, resume, budgets, model per agent, `forge` CLI.
*Done when:* `forge start --doc examples/sample-prd.pdf --mode checkpoint` reaches the end of Sprint 0 with green gates.

**Phase 6: Sprint engine.** Contract lock, worktree manager, parallel backend/frontend build with mocks, integration, the automated quality tools from Section 16, fresh-context review loop, QA with Playwright/axe/Lighthouse, demo video, retro, LEARNINGS and the reuse registry, sprint tags.
*Done when:* a sample app (React + Express + PostgreSQL, monorepo) completes 2 sprints end to end.

**Phase 7: Change management.** `/forge:change`, impact analysis, stale-ticket detection, re-planning with roadmap diff, `/forge:diff`, `/forge:history`, `/forge:rollback`, `/forge:hotfix`.
*Done when:* a mid-project CR (e.g. "add a role-based admin area") is analyzed, approved, re-planned and delivered in the next sprint with full traceability.

**Phase 8: Server, dashboard and Slack.** All screens in Section 20.2, live updates, Slack approvals.
*Done when:* I can run a whole project and approve every gate from the dashboard or Slack.

**Phase 9: Repo setups and extra stack packs.** Several-repo workspaces, microservices template with Pact, micro-frontends with Module Federation; `nextjs` and `nestjs` packs; existing-codebase mode; Jira/Linear sync adapters.
*Done when:* the microservices and existing-codebase golden projects pass in the eval suite.

**Phase 10: Evals and hardening.** The full `evals/` suite, security reviewer, docs, 10-minute quickstart, plugin publishing instructions.
*Done when:* `pnpm eval` runs all golden projects and produces a comparison report.

---

## 22. Rules for you (Claude Code) while building this

- Ask me before deciding anything this brief leaves open. Otherwise, pick a sensible default and record it in `docs/DECISIONS.md`.
- Check that every tool, library and MCP server exists, and use its current install command, before relying on it.
- Keep agent prompts short, specific and role-bound: inputs, outputs, JSON schema, definition of done, skills to load.
- No secrets in files; use `.env.example`. Use synthetic data only.
- Small, composable modules; every package has tests.
- Don't start a phase until the previous one meets its "done when" criteria.

---

## 23. Kickoff prompt (paste into Claude Code)

> Read `PROJECT_BRIEF.md` fully. Summarize your understanding in 10–15 bullet points, list your open questions, flag any tool or MCP server from the brief that you cannot verify, and propose the exact file list for Phase 1. Wait for my approval before writing code. Use Node.js (TypeScript) for the orchestrator, CLI and server, and React (TypeScript + Vite) for the dashboard, in a pnpm + Turborepo monorepo.