import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { UsageRecord } from '../schemas/logs.js';
import {
  appendEvent,
  appendUsage,
  budgetState,
  readEvents,
  readUsage,
  summarizeUsage,
} from './logs.js';

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'forge-logs-'));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const usage = (over: Partial<UsageRecord>): UsageRecord => ({
  at: '2026-12-03T10:00:00Z',
  agent: 'backend-developer',
  model: 'sonnet',
  ticket: null,
  sprint: null,
  inputTokens: 1000,
  outputTokens: 200,
  costUsd: 0.1,
  estimated: false,
  ...over,
});

describe('event and usage logs', () => {
  it('appends and reads validated events', async () => {
    await appendEvent(root, {
      at: '2026-12-03T10:00:00Z',
      from: 'INTAKE',
      to: 'DISCOVERY',
      by: 'orchestrator',
      summary: 'go',
    });
    await appendEvent(root, {
      at: '2026-12-03T11:00:00Z',
      from: 'PRD_REVIEW',
      to: 'STACK_PROPOSAL',
      by: 'user',
      summary: 'G1',
      gate: 'G1',
      decision: 'approved',
    });
    expect((await readEvents(root)).map((e) => e.to)).toEqual(['DISCOVERY', 'STACK_PROPOSAL']);
  });

  it('rejects invalid events', async () => {
    await expect(
      appendEvent(root, { at: 'yesterday', from: 'A', to: 'B', by: 'x', summary: '' }),
    ).rejects.toThrow();
  });

  it('returns empty lists when no logs exist yet', async () => {
    expect(await readEvents(root)).toEqual([]);
    expect(await readUsage(root)).toEqual([]);
  });

  it('summarizes usage per agent, sprint and ticket', async () => {
    await appendUsage(root, usage({ costUsd: 0.25, sprint: 1, ticket: 'BE-001' }));
    await appendUsage(root, usage({ costUsd: 0.5, sprint: 1, ticket: 'BE-001' }));
    await appendUsage(
      root,
      usage({ agent: 'code-reviewer', costUsd: 1.1, sprint: 2, estimated: true }),
    );
    expect(summarizeUsage(await readUsage(root))).toEqual({
      totalUsd: 1.85,
      byAgent: { 'backend-developer': 0.75, 'code-reviewer': 1.1 },
      bySprint: { '1': 0.75, '2': 1.1 },
      byTicket: { 'BE-001': 0.75 },
      estimated: true,
    });
  });
});

describe('budget state (§18)', () => {
  it.each([
    [10, 50, 'ok'],
    [40, 50, 'warn'],
    [50, 50, 'exceeded'],
    [999, null, 'unlimited'],
  ] as const)('spent %d of %s → %s', (spent, budget, state) => {
    expect(budgetState(spent, budget)).toBe(state);
  });
});
