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

const done = (agent: string, data: Record<string, unknown> = {}, artifacts: string[] = []) => ({
  agent,
  status: 'done',
  summary: `${agent} finished.`,
  artifacts: artifacts.map((path) => ({ path, artifact: null, version: null, change: 'created' })),
  questions: [],
  assumptions: [],
  data,
});

const ticket = (id: string, dependsOn: string[] = []) =>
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
  });

const PRD = doc(
  'PRD',
  '# PRD\n\n| FR-001 | Checkout | Must |\n\n- Given a cart, When checkout, Then an order\n\n## Version history\n',
);

/** A scripted team that writes valid artifacts, like the real agents would. */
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
    'product-manager': () => ({
      files: { '.forge/docs/PRD.md': PRD },
      result: done('product-manager'),
    }),
    'solution-architect': (req): ScriptedTurn =>
      req.prompt.includes('(mode: stack)')
        ? {
            files: {
              '.forge/docs/TECH_STACK.md': doc('TECH_STACK', '# Stack\n'),
              '.forge/docs/adr/ADR-0001-stack.md': '# ADR-0001\n',
            },
            result: done('solution-architect', {
              packs: ['react-vite', 'express'],
              stack: { frontend: 'react-vite' },
            }),
          }
        : {
            files: {
              '.forge/docs/design/HLD.md': doc('HLD', '# HLD\n'),
              '.forge/docs/design/API_CONTRACT.yaml':
                'openapi: 3.1.0\ninfo: { title: Store, version: 1.0.0 }\npaths: {}\n',
            },
            result: done('solution-architect', { apiContractVersion: '1.0.0' }),
          },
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
    'scrum-master': (req): ScriptedTurn =>
      req.prompt.includes('(mode: backlog)')
        ? {
            files: {
              '.forge/tickets/DB-001.json': ticket('DB-001'),
              '.forge/tickets/BE-001.json': ticket('BE-001', ['DB-001']),
            },
            result: done('scrum-master'),
          }
        : {
            files: {
              '.forge/sprints/ROADMAP.md': doc('ROADMAP', '# Roadmap\n'),
              '.forge/TRACEABILITY.json': '{}',
            },
            result: done('scrum-master', { tickets: 2, sprints: 2, cycle: false }),
          },
  };
  return { ...base, ...overrides };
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
