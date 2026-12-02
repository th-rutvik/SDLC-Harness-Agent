import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { renderArtifact } from '@sprintforge/core';

import {
  ScriptedRunner,
  type ScriptedHandler,
  type ScriptedTurn,
} from '../runner/scripted-runner.js';

const doc = (artifact: string, body: string) =>
  renderArtifact(
    {
      artifact,
      version: '1.0.0',
      status: 'draft',
      updated: '2026-12-03',
      changelog: [
        { version: '1.0.0', date: '2026-12-03', summary: `Initial ${artifact}`, cr: null },
      ],
    },
    body,
  );

const done = (agent: string, data: Record<string, unknown> = {}) => ({
  agent,
  status: 'done',
  summary: `${agent} finished.`,
  artifacts: [],
  questions: [],
  assumptions: [],
  data,
});

const ticket = (id: string, dependsOn: string[] = [], extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    id,
    type: 'story',
    epic: 'EPIC-001',
    title: `Ticket ${id}`,
    description: '',
    acceptanceCriteria: ['Given a cart, When the shopper checks out, Then an order is created'],
    linkedRequirements: ['FR-001'],
    builtAgainst: { prd: '1.0.0', apiContract: '1.0.0', dbSchema: '1.0.0' },
    repo: 'app',
    service: 'api',
    assignee: 'backend-developer',
    storyPoints: 3,
    actualEffort: null,
    priority: 'P0',
    sprint: 0,
    dependsOn,
    status: 'todo',
    branch: null,
    worktree: null,
    prUrl: null,
    changeRequest: null,
    history: [],
    ...extra,
  });

const PRD = doc(
  'PRD',
  '# PRD\n\n| FR-001 | Checkout | Must |\n\n- Given a cart, When checkout, Then an order\n\n## Version history\n',
);

const PRD_1_1 = renderArtifact(
  {
    artifact: 'PRD',
    version: '1.1.0',
    status: 'draft',
    updated: '2026-12-03',
    changelog: [
      { version: '1.0.0', date: '2026-12-03', summary: 'Initial PRD', cr: null },
      { version: '1.1.0', date: '2026-12-03', summary: 'Role-based admin area', cr: 'CR-001' },
    ],
  },
  '# PRD\n\n| FR-001 | Checkout | Must |\n| FR-002 | Admin area | Must |\n\n## Version history\n',
);

/** change-manager: analyze writes the impact analysis; apply adds a CR ticket for the next sprint. */
function changeManager(prompt: string): ScriptedTurn {
  const cr = /(CR-\d{3})/.exec(prompt)?.[1] ?? 'CR-001';
  if (prompt.includes('(mode: apply)')) {
    return {
      files: {
        '.forge/tickets/CH-001.json': ticket('CH-001', [], {
          type: 'change',
          title: 'Role-based admin area',
          linkedRequirements: ['FR-002'],
          builtAgainst: { prd: '1.1.0', apiContract: '1.0.0', dbSchema: '1.0.0' },
          sprint: 1,
          changeRequest: cr,
        }),
      },
      result: done('change-manager', { cr, status: 'approved', newTickets: 1 }),
    };
  }
  return {
    result: done('change-manager', {
      cr,
      classification: 'MINOR',
      status: 'proposed',
      artifactBumps: [{ artifact: 'PRD', from: '1.0.0', to: '1.1.0' }],
      breakingApi: false,
      migrationNeeded: true,
      effortPoints: 5,
    }),
  };
}

function productManager(prompt: string): ScriptedTurn {
  if (prompt.includes('(mode: revise)')) {
    return {
      files: { '.forge/docs/PRD.md': PRD_1_1 },
      result: done('product-manager', { prdVersion: '1.1.0' }),
    };
  }
  if (prompt.includes('(mode: demo-acceptance)')) {
    return {
      files: { [`${sprintPath(prompt)}/demo.md`]: '# Demo\n' },
      result: done('product-manager', { stories: [] }),
    };
  }
  return { files: { '.forge/docs/PRD.md': PRD }, result: done('product-manager') };
}

/** The sprint folder named in a prompt ("sprint 1" → ".forge/sprints/sprint-1"). */
const sprintPath = (prompt: string) =>
  `.forge/sprints/sprint-${/sprint (\d+)/.exec(prompt)?.[1] ?? '0'}`;

const PACKAGE_JSON = `${JSON.stringify(
  {
    name: 'app',
    private: true,
    scripts: { lint: 'true', typecheck: 'true', test: 'true', build: 'true' },
  },
  null,
  2,
)}\n`;

/** A developer writes a package.json (identical in every branch) and one source file per ticket. */
function developer(agent: string): ScriptedHandler {
  return (req) => {
    const id = /Implement ([A-Z]+-\d+)/.exec(req.prompt)?.[1] ?? 'X-000';
    return {
      files: {
        'package.json': PACKAGE_JSON,
        [`src/${id}.ts`]: `export const ${id.replace('-', '_')} = true;\n`,
      },
      result: done(agent, { ticket: id, branch: 'feat', devTest: { lint: 'pass', test: 'pass' } }),
    };
  };
}

function scrumMaster(prompt: string): ScriptedTurn {
  if (prompt.includes('(mode: planning)')) {
    return {
      files: { [`${sprintPath(prompt)}/plan.md`]: '# Plan\n' },
      result: done('scrum-master'),
    };
  }
  if (prompt.includes('(mode: replan)')) {
    return {
      files: { '.forge/sprints/ROADMAP.md': doc('ROADMAP', '# Roadmap (re-planned)\n') },
      result: done('scrum-master'),
    };
  }
  if (prompt.includes('(mode: retro)')) {
    return {
      files: { [`${sprintPath(prompt)}/retro.md`]: '# Retro\n' },
      result: done('scrum-master'),
    };
  }
  if (prompt.includes('(mode: backlog)')) {
    return {
      files: {
        '.forge/tickets/DB-001.json': ticket('DB-001'),
        '.forge/tickets/BE-001.json': ticket('BE-001', ['DB-001']),
        '.forge/tickets/FE-001.json': ticket('FE-001', [], {
          sprint: 1,
          assignee: 'frontend-developer',
        }),
      },
      result: done('scrum-master'),
    };
  }
  return {
    files: {
      '.forge/sprints/ROADMAP.md': doc('ROADMAP', '# Roadmap\n'),
      '.forge/TRACEABILITY.json': '{}',
    },
    result: done('scrum-master', { tickets: 3, sprints: 2, cycle: false }),
  };
}

function architect(prompt: string): ScriptedTurn {
  if (prompt.includes('(mode: stack)')) {
    return {
      files: {
        '.forge/docs/TECH_STACK.md': doc('TECH_STACK', '# Stack\n'),
        '.forge/docs/adr/ADR-0001-stack.md': '# ADR-0001\n',
      },
      result: done('solution-architect', {
        packs: ['react-vite', 'express'],
        stack: { frontend: 'react-vite' },
      }),
    };
  }
  return {
    files: {
      '.forge/docs/design/HLD.md': doc('HLD', '# HLD\n'),
      '.forge/docs/design/API_CONTRACT.yaml':
        'openapi: 3.1.0\ninfo: { title: Store, version: 1.0.0 }\npaths: {}\n',
    },
    result: done('solution-architect', { apiContractVersion: '1.0.0', breakingChanges: [] }),
  };
}

/** A scripted team that writes valid artifacts and code, like the real agents would. */
export function fakeTeamHandlers(
  overrides: Record<string, ScriptedHandler> = {},
): Record<string, ScriptedHandler> {
  const base: Record<string, ScriptedHandler> = {
    'codebase-analyst': () => ({
      files: { '.forge/docs/as-is/CONVENTIONS.md': '# Conventions\n' },
      result: done('codebase-analyst'),
    }),
    'document-analyst': () => ({
      files: {
        '.forge/docs/REQUIREMENTS_EXTRACT.json': JSON.stringify({
          requirements: [{ id: 'FR-001' }],
        }),
        '.forge/docs/GAP_REPORT.md': '# Gaps\n- Payment provider not chosen\n',
      },
      result: done('document-analyst', { requirementCount: 1 }),
    }),
    'product-manager': (req) => productManager(req.prompt),
    'solution-architect': (req) => architect(req.prompt),
    'database-designer': () => ({
      files: {
        '.forge/docs/design/ERD.md': doc('ERD', '# ERD\n'),
        '.forge/docs/design/DB_SCHEMA.md': doc('DB_SCHEMA', '# Schema\n'),
      },
      result: done('database-designer'),
    }),
    'ui-ux-designer': () => ({
      files: {
        '.forge/docs/design/ui/SCREENS.md': doc('UI_SPEC', '# Screens\n'),
        '.forge/docs/design/ui/TOKENS.json': '{}',
      },
      result: done('ui-ux-designer'),
    }),
    'scrum-master': (req) => scrumMaster(req.prompt),
    'backend-developer': developer('backend-developer'),
    'frontend-developer': developer('frontend-developer'),
    'code-reviewer': () => ({
      result: done('code-reviewer', {
        verdict: 'approved',
        findings: [],
        checks: {
          lint: 'pass',
          coverageChangedPct: 88,
          duplicationPct: 1,
          architectureViolations: 0,
          semgrep: 'pass',
          gitleaks: 'pass',
        },
      }),
    }),
    'change-manager': (req) => changeManager(req.prompt),
    'tech-writer': () => ({
      files: { '.forge/REUSE_REGISTRY.md': '# Reuse registry\n- **orders** (`src/BE-001.ts`)\n' },
      result: done('tech-writer', { updated: ['.forge/REUSE_REGISTRY.md'] }),
    }),
    'qa-engineer': (req) =>
      req.prompt.includes('(mode: demo-recording)')
        ? {
            files: { [`${sprintPath(req.prompt)}/demo/checkout.webm`]: 'fake-video' },
            result: done('qa-engineer', {
              media: [`${sprintPath(req.prompt)}/demo/checkout.webm`],
            }),
          }
        : qaRun(req.prompt),
  };
  return { ...base, ...overrides };
}

function qaRun(prompt: string): ScriptedTurn {
  return {
    files: { [`${sprintPath(prompt)}/qa-report.md`]: '# QA\n' },
    result: done('qa-engineer', {
      testsRun: 10,
      passed: 10,
      failed: 0,
      openP0P1: 0,
      a11y: { serious: 0, critical: 0 },
      lighthouse: { performance: 92 },
      contract: 'pass',
    }),
  };
}

export function fakeTeam(overrides: Record<string, ScriptedHandler> = {}): ScriptedRunner {
  return new ScriptedRunner(fakeTeamHandlers(overrides), async (cwd, path, content) => {
    await mkdir(dirname(join(cwd, path)), { recursive: true });
    await writeFile(join(cwd, path), content);
  });
}

export const blockedResult = (agent: string) => ({
  agent,
  status: 'blocked',
  summary: 'Need answers.',
  artifacts: [],
  questions: [
    { id: 'Q1', question: 'Who are the users?', options: ['Families', 'Teams'], blocking: true },
  ],
  assumptions: [],
  data: {},
});
