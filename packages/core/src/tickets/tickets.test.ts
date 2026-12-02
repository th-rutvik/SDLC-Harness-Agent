import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { TicketSchema, type Ticket } from '../schemas/ticket.js';
import { DependencyCycleError, findCycle, missingDependencies, planOrder } from './graph.js';
import { checkDefinitionOfReady } from './readiness.js';
import { TICKET_TRANSITIONS, TicketStore } from './ticket-store.js';

const templatePath = fileURLToPath(
  new URL('../../../../templates/ticket.template.json', import.meta.url),
);

function ticket(id: string, over: Partial<Ticket> = {}): Ticket {
  return {
    id,
    type: 'story',
    epic: 'EPIC-001',
    title: `Ticket ${id}`,
    description: '',
    acceptanceCriteria: ['Given a, When b, Then c'],
    linkedRequirements: ['FR-001'],
    builtAgainst: { prd: '1.0.0', apiContract: '1.0.0' },
    repo: 'app',
    service: 'api',
    assignee: 'backend-developer',
    storyPoints: 3,
    actualEffort: null,
    priority: 'P1',
    sprint: 1,
    dependsOn: [],
    status: 'todo',
    branch: null,
    worktree: null,
    prUrl: null,
    changeRequest: null,
    history: [],
    ...over,
  };
}

describe('ticket schema', () => {
  it('accepts templates/ticket.template.json', async () => {
    expect(TicketSchema.safeParse(JSON.parse(await readFile(templatePath, 'utf8'))).success).toBe(
      true,
    );
  });

  it('rejects bad ids, statuses and oversized estimates', () => {
    expect(TicketSchema.safeParse(ticket('X-1')).success).toBe(false);
    expect(TicketSchema.safeParse({ ...ticket('BE-001'), status: 'wip' }).success).toBe(false);
    expect(TicketSchema.safeParse(ticket('BE-001', { storyPoints: 13 })).success).toBe(false);
  });
});

describe('TicketStore', () => {
  let root: string;
  let store: TicketStore;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'forge-tickets-'));
    store = new TicketStore(root, () => new Date('2026-12-03T12:00:00Z'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('saves, reads and lists tickets sorted by id', async () => {
    await store.save(ticket('FE-002'));
    await store.save(ticket('BE-001'));
    expect((await store.list()).map((t) => t.id)).toEqual(['BE-001', 'FE-002']);
    expect(await store.get('BE-001')).toEqual(ticket('BE-001'));
  });

  it('allows only valid status transitions and records history', async () => {
    await store.save(ticket('BE-001'));
    await expect(store.transition('BE-001', 'done', 'qa-engineer')).rejects.toThrow(
      /cannot go from todo to done/,
    );
    for (const to of [
      'ready',
      'in_progress',
      'in_review',
      'changes_requested',
      'in_review',
      'dev_tested',
      'in_qa',
      'done',
    ] as const) {
      await store.transition('BE-001', to, 'orchestrator');
    }
    const done = await store.get('BE-001');
    expect(done.status).toBe('done');
    expect(done.history.map((h) => h.event)).toEqual([
      'ready',
      'in_progress',
      'in_review',
      'changes_requested',
      'in_review',
      'dev_tested',
      'in_qa',
      'done',
    ]);
    expect(done.history[0]).toMatchObject({ at: '2026-12-03T12:00:00.000Z', by: 'orchestrator' });
  });

  it('every status can reach "stale" or leave "blocked"/"stale" (no dead ends)', () => {
    for (const [from, targets] of Object.entries(TICKET_TRANSITIONS)) {
      expect(targets.length, from).toBeGreaterThan(0);
    }
  });

  it('marks tickets built against older versions as stale, including done ones', async () => {
    await store.save(ticket('BE-001', { builtAgainst: { apiContract: '1.0.0' }, status: 'done' }));
    await store.save(
      ticket('FE-001', { builtAgainst: { apiContract: '1.1.0' }, status: 'in_progress' }),
    );
    await store.save(ticket('DB-001', { builtAgainst: { dbSchema: '1.0.0' } }));
    const changed = await store.markStale(
      { apiContract: '1.1.0', dbSchema: '1.0.0' },
      'change-manager',
      'CR-002',
    );
    expect(changed).toEqual(['BE-001']);
    const stale = await store.get('BE-001');
    expect(stale.status).toBe('stale');
    expect(stale.history.at(-1)?.note).toBe('built against older apiContract 1.0.0→1.1.0 (CR-002)');
  });

  it('rejects path-like ids', async () => {
    await expect(store.get('../../etc/passwd')).rejects.toThrow(/Invalid ticket id/);
  });
});

describe('dependency graph', () => {
  it('orders dependencies first, then priority, then how many each unblocks', () => {
    const tickets = [
      ticket('FE-001', { dependsOn: ['BE-001'], priority: 'P0' }),
      ticket('BE-001', { dependsOn: ['DB-001'], priority: 'P0' }),
      ticket('DB-001', { priority: 'P1' }),
      ticket('OPS-001', { priority: 'P0' }),
      ticket('DB-002', { priority: 'P1' }),
      ticket('BE-002', { dependsOn: ['DB-002'], priority: 'P1' }),
      ticket('BE-003', { dependsOn: ['DB-002'], priority: 'P1' }),
    ];
    // Same priority: DB-001 unblocks BE-001, so it beats the leaves BE-002/BE-003.
    expect(planOrder(tickets)).toEqual([
      'OPS-001',
      'DB-002',
      'DB-001',
      'BE-001',
      'FE-001',
      'BE-002',
      'BE-003',
    ]);
  });

  it('finds cycles and refuses to plan them', () => {
    const tickets = [
      ticket('BE-001', { dependsOn: ['BE-002'] }),
      ticket('BE-002', { dependsOn: ['BE-003'] }),
      ticket('BE-003', { dependsOn: ['BE-001'] }),
    ];
    expect(findCycle(tickets)).toEqual(['BE-001', 'BE-002', 'BE-003', 'BE-001']);
    expect(() => planOrder(tickets)).toThrow(DependencyCycleError);
    expect(findCycle([ticket('BE-001')])).toBeNull();
  });

  it('reports dependencies on tickets that do not exist', () => {
    expect(missingDependencies([ticket('FE-001', { dependsOn: ['BE-404'] })])).toEqual([
      { ticket: 'FE-001', missing: 'BE-404' },
    ]);
  });
});

describe('Definition of Ready', () => {
  const ctx = (tickets: Ticket[] = []) => ({
    requirements: new Set(['FR-001']),
    latestVersions: { prd: '1.0.0', apiContract: '1.0.0' },
    tickets: new Map(tickets.map((t) => [t.id, t])),
  });

  it('passes a complete ticket', () => {
    expect(checkDefinitionOfReady(ticket('BE-001'), ctx())).toEqual({ ready: true, reasons: [] });
  });

  it('lists every failing check', () => {
    const bad = ticket('BE-001', {
      acceptanceCriteria: [],
      linkedRequirements: ['FR-099'],
      builtAgainst: { apiContract: '0.9.0' },
      dependsOn: ['DB-001'],
      storyPoints: 8,
      service: ' ',
    });
    const result = checkDefinitionOfReady(bad, {
      ...ctx([ticket('DB-001')]),
      designAvailable: () => false,
    });
    expect(result.ready).toBe(false);
    expect(result.reasons).toEqual([
      'no acceptance criteria',
      'linked requirements not in the PRD: FR-099',
      'the design it needs does not exist yet',
      'built against older versions: apiContract 0.9.0→1.0.0',
      'unresolved dependencies: DB-001',
      'too big (8 points); split it',
      'repo or service not set',
    ]);
  });

  it('treats dependencies planned earlier in the same sprint as satisfied', () => {
    const t = ticket('BE-001', { dependsOn: ['DB-001'] });
    const result = checkDefinitionOfReady(t, {
      ...ctx([ticket('DB-001')]),
      plannedBefore: new Set(['DB-001']),
    });
    expect(result.ready).toBe(true);
  });
});
