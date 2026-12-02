import { describe, expect, it } from 'vitest';

import { canAutoPass, GATE_POLICY, GATES } from './gates.js';
import {
  createForgeActor,
  restoreForgeActor,
  StateFileSchema,
  toStateFile,
} from './persistence.js';

describe('state persistence', () => {
  it('round-trips a run through state.json, including history inside a CR', () => {
    const a = createForgeActor({ mode: 'supervised', budgetUsd: 50 });
    a.send({ type: 'SET_PLAN', totalSprints: 3 });
    for (const type of ['NEXT', 'NEXT', 'REQUEST_CHANGES'] as const) a.send({ type });
    a.send({ type: 'USAGE', costUsd: 2.5 });

    const file = JSON.parse(
      JSON.stringify(toStateFile(a, new Date('2026-12-03T10:00:00Z'))),
    ) as unknown;
    expect(StateFileSchema.parse(file)).toMatchObject({
      state: 'CHANGE_REQUEST',
      status: 'CHANGE_REQUEST',
      mode: 'supervised',
      updatedAt: '2026-12-03T10:00:00.000Z',
    });

    const restored = restoreForgeActor(file);
    expect(restored.getSnapshot().context).toMatchObject({
      spentUsd: 2.5,
      totalSprints: 3,
      budgetUsd: 50,
    });
    restored.send({ type: 'CR_DONE' });
    expect(toStateFile(restored)).toMatchObject({ state: 'PRD_REVIEW', pendingGate: 'G1' });
  });

  it('round-trips mid-sprint', () => {
    const a = createForgeActor({ mode: 'autopilot' });
    for (let i = 0; i < 8; i++) a.send({ type: 'NEXT' });
    const before = toStateFile(a);
    expect(before).toMatchObject({ state: 'SPRINT', sprintPhase: 'BUILD', sprint: 0 });
    const after = toStateFile(restoreForgeActor(JSON.parse(JSON.stringify(before))));
    expect(after).toMatchObject({ state: 'SPRINT', sprintPhase: 'BUILD', sprint: 0 });
  });

  it('rejects an invalid state file', () => {
    expect(() => restoreForgeActor({ state: 'INTAKE' })).toThrow();
  });
});

describe('gate policy', () => {
  const ctx = { lastSprintGreen: true, spentUsd: 0, budgetUsd: null };

  it('never auto-passes G6 in any mode', () => {
    for (const mode of ['supervised', 'checkpoint', 'autopilot'] as const) {
      expect(canAutoPass('G6', { ...ctx, mode })).toBe(false);
    }
  });

  it('supervised pauses at every gate', () => {
    expect(GATES.every((g) => !canAutoPass(g, { ...ctx, mode: 'supervised' }))).toBe(true);
  });

  it('autopilot G5 needs a green sprint and remaining budget', () => {
    expect(GATE_POLICY.autopilot.G5).toBe('continue_if_green');
    expect(canAutoPass('G5', { ...ctx, mode: 'autopilot' })).toBe(true);
    expect(canAutoPass('G5', { ...ctx, mode: 'autopilot', lastSprintGreen: false })).toBe(false);
    expect(canAutoPass('G5', { ...ctx, mode: 'autopilot', spentUsd: 10, budgetUsd: 10 })).toBe(
      false,
    );
  });
});
