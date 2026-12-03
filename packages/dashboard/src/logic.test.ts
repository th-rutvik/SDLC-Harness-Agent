import { describe, expect, it } from 'vitest';

import type { Ticket, TraceRow } from './api/types.js';
import { burndown, velocity } from './components/chart-data.js';
import { niceMax } from './components/charts.js';
import { sideBySide } from './components/DiffView.js';
import { operations } from './components/OpenApiView.js';
import { statusTone, whereLabel } from './layout/Shell.js';
import { groupKey } from './screens/Board.js';
import { replanVersions } from './screens/Changes.js';
import { phaseIndex, stepState } from './screens/Pipeline.js';
import { withModel } from './screens/Settings.js';
import { coverage } from './screens/Trace.js';

const ticket = (over: Partial<Ticket>): Ticket => ({
  id: 'BE-001',
  type: 'story',
  title: 'Checkout API',
  description: '',
  acceptanceCriteria: [],
  linkedRequirements: [],
  repo: 'app',
  service: 'app',
  assignee: 'backend-developer',
  storyPoints: 3,
  priority: 'P1',
  sprint: 1,
  dependsOn: [],
  status: 'todo',
  branch: null,
  prUrl: null,
  changeRequest: null,
  history: [],
  ...over,
});

describe('side-by-side diff', () => {
  it('pairs a changed line and keeps added and removed lines apart', () => {
    const rows = sideBySide('a\nb\nc\n', 'a\nB\nc\nd\n');
    expect(rows).toEqual([
      { left: 'a', right: 'a', kind: 'same' },
      { left: 'b', right: 'B', kind: 'changed' },
      { left: 'c', right: 'c', kind: 'same' },
      { left: null, right: 'd', kind: 'added' },
    ]);
    expect(sideBySide('x\ny\n', 'x\n').at(-1)).toEqual({ left: 'y', right: null, kind: 'removed' });
  });
});

describe('OpenAPI endpoints', () => {
  it('lists operations from YAML', () => {
    const yaml = [
      'openapi: 3.1.0',
      'info: { title: Store API, version: 1.2.0 }',
      'paths:',
      '  /orders:',
      '    get: { summary: List orders, responses: { "200": {} } }',
      '    post: { operationId: createOrder, responses: { "201": {}, "400": {} } }',
    ].join('\n');
    expect(operations(yaml)).toEqual({
      title: 'Store API 1.2.0',
      operations: [
        { method: 'GET', path: '/orders', summary: 'List orders', responses: ['200'] },
        { method: 'POST', path: '/orders', summary: 'createOrder', responses: ['201', '400'] },
      ],
    });
  });
});

describe('charts data', () => {
  it('burns down points on the day tickets are done, against an ideal line', () => {
    const tickets = [
      ticket({
        id: 'A',
        storyPoints: 3,
        status: 'done',
        history: [
          { at: '2026-12-01T09:00:00Z', by: 'x', event: 'in_progress', note: '' },
          { at: '2026-12-02T09:00:00Z', by: 'x', event: 'done', note: '' },
        ],
      }),
      ticket({
        id: 'B',
        storyPoints: 5,
        history: [{ at: '2026-12-03T09:00:00Z', by: 'x', event: 'in_progress', note: '' }],
      }),
    ];
    expect(burndown(tickets)).toEqual([
      { label: '12-01', value: 8, reference: 8 },
      { label: '12-02', value: 5, reference: 4 },
      { label: '12-03', value: 5, reference: 0 },
    ]);
  });

  it('counts completed points per sprint', () => {
    const tickets = [
      ticket({ sprint: 0, status: 'done', storyPoints: 2 }),
      ticket({ sprint: 0, storyPoints: 3 }),
      ticket({
        sprint: 1,
        status: 'stale',
        storyPoints: 5,
        history: [{ at: '2026-12-02T09:00:00Z', by: 'qa-engineer', event: 'done', note: '' }],
      }),
    ];
    expect(velocity(tickets)).toEqual([
      { label: 'Sprint 0', value: 2, note: '5 planned' },
      { label: 'Sprint 1', value: 5, note: '5 planned' },
    ]);
  });
});

describe('axis maximum', () => {
  it('rounds up to 1, 2 or 5 times a power of ten', () => {
    expect([0, 0.13, 0.33, 3, 7, 18, 120].map(niceMax)).toEqual([1, 0.2, 0.5, 5, 10, 20, 200]);
  });
});

describe('screen helpers', () => {
  const row = (over: Partial<TraceRow>): TraceRow => ({
    id: 'FR-001',
    priority: 'must',
    tickets: ['BE-001'],
    prs: [],
    tests: [{ id: 'E2E-1', result: 'pass' }],
    demoSprint: 1,
    ...over,
  });

  it('rates traceability coverage, worst problem first', () => {
    expect(coverage(row({}))).toBe('covered');
    expect(coverage(row({ tests: [] }))).toBe('no test');
    expect(coverage(row({ tickets: [], tests: [] }))).toBe('no ticket');
    expect(coverage(row({ tests: [{ id: 'E2E-1', result: 'fail' }] }))).toBe('failing');
    expect(coverage(row({ tests: [{ id: 'E2E-1', result: 'not_run' }] }))).toBe('not run');
    expect(coverage(row({ priority: 'wont', tickets: [] }))).toBe('won’t');
  });

  it('groups the board', () => {
    expect(groupKey(ticket({ sprint: null }), 'sprint')).toBe('Unplanned');
    expect(groupKey(ticket({ repo: 'web', service: 'checkout' }), 'repo')).toBe('web / checkout');
    expect(groupKey(ticket({}), 'assignee')).toBe('backend-developer');
  });

  it('places states on the timeline', () => {
    expect(phaseIndex('INTAKE')).toBe(0);
    expect(phaseIndex('SPRINT_DONE')).toBe(phaseIndex('SPRINT'));
    expect(phaseIndex('HOTFIX_RELEASE')).toBe(phaseIndex('MAINTENANCE'));
    expect([stepState(1, 2), stepState(2, 2), stepState(3, 2)]).toEqual([
      'done',
      'current',
      'todo',
    ]);
  });

  it('labels the run status', () => {
    const base = {
      project: true,
      running: false,
      mode: 'supervised' as const,
      spentUsd: 0,
      lastOutcome: null,
      lastError: null,
    };
    const state = {
      state: 'PRD_REVIEW',
      sprintPhase: null,
      sprint: null,
      status: 'RUNNING' as const,
      pendingGate: 'G1' as const,
    };
    expect(statusTone({ ...base, state })).toEqual({ tone: 'warning', label: 'Waiting at G1' });
    expect(statusTone({ ...base, state: { ...state, status: 'BLOCKED' } })).toEqual({
      tone: 'critical',
      label: 'Blocked',
    });
    expect(statusTone({ ...base, running: true, state: { ...state, pendingGate: null } })).toEqual({
      tone: 'info',
      label: 'Running',
    });
    expect(whereLabel({ ...state, state: 'SPRINT', sprint: 2, sprintPhase: 'BUILD' })).toBe(
      'SPRINT · sprint 2 BUILD',
    );
  });

  it('finds the roadmap versions around a re-plan', () => {
    const log = [{ version: '1.0.0' }, { version: '1.1.0', cr: 'CR-001' }];
    expect(replanVersions(log, 'CR-001')).toEqual({ before: '1.0.0', after: '1.1.0' });
    expect(replanVersions(log, 'CR-002')).toEqual({ before: '', after: '' });
  });

  it('sets and clears model overrides', () => {
    expect(withModel({ a: 'opus' }, 'b', 'haiku')).toEqual({ a: 'opus', b: 'haiku' });
    expect(withModel({ a: 'opus', b: 'haiku' }, 'b', '')).toEqual({ a: 'opus' });
  });
});
