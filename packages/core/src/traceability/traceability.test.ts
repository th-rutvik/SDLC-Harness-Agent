import { describe, expect, it } from 'vitest';

import type { Ticket } from '../schemas/ticket.js';
import { buildTraceability, coverageGaps, releaseBlockers } from './traceability.js';

const t = (id: string, reqs: string[], prUrl: string | null = null) =>
  ({ id, linkedRequirements: reqs, prUrl }) as unknown as Ticket;

const trace = buildTraceability({
  now: new Date('2026-12-03T00:00:00Z'),
  requirements: [
    { id: 'FR-001', priority: 'must' },
    { id: 'FR-002', priority: 'must' },
    { id: 'FR-003', priority: 'must' },
    { id: 'FR-004', priority: 'should' },
    { id: 'FR-005', priority: 'wont' },
  ],
  tickets: [
    t('BE-001', ['FR-001'], 'https://example.invalid/pr/1'),
    t('FE-001', ['FR-001', 'FR-002']),
    t('BE-002', ['FR-003']),
  ],
  tests: [
    { id: 'E2E-01', result: 'pass', requirements: ['FR-001'] },
    { id: 'E2E-02', result: 'fail', requirements: ['FR-002'] },
    { id: 'UT-03', result: 'pass', requirements: ['FR-002'] },
  ],
  demos: [
    { sprint: 2, tickets: ['FE-001'] },
    { sprint: 1, tickets: ['BE-001'] },
  ],
});

describe('traceability', () => {
  it('links requirement → tickets → PRs → tests → first demo', () => {
    expect(trace.requirements[0]).toEqual({
      id: 'FR-001',
      priority: 'must',
      tickets: ['BE-001', 'FE-001'],
      prs: ['https://example.invalid/pr/1'],
      tests: [{ id: 'E2E-01', result: 'pass' }],
      demoSprint: 1,
    });
    expect(trace.updatedAt).toBe('2026-12-03T00:00:00.000Z');
  });

  it('flags coverage gaps, ignoring Won’t requirements', () => {
    expect(coverageGaps(trace)).toEqual({
      noTicket: ['FR-004'],
      noTest: ['FR-003', 'FR-004'],
      failing: ['FR-002'],
    });
  });

  it('blocks release for Must requirements without a passing test, or with a failing one', () => {
    expect(releaseBlockers(trace)).toEqual(['FR-002', 'FR-003']);
  });
});
