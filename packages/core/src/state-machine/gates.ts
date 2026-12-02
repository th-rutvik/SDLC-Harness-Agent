import type { DeliveryMode } from '../schemas/common.js';

export const GATES = ['G1', 'G2', 'G3', 'G4', 'G5', 'G6'] as const;
export type GateId = (typeof GATES)[number];

/** Which state each gate guards (PROJECT_BRIEF.md §19 state machine). */
export const GATE_STATE: Readonly<Record<GateId, string>> = {
  G1: 'PRD_REVIEW',
  G2: 'STACK_REVIEW',
  G3: 'ARCH_REVIEW',
  G4: 'ROADMAP_REVIEW',
  G5: 'SPRINT_REVIEW',
  G6: 'RELEASE',
};

export type GatePolicy = 'pause' | 'continue' | 'continue_if_green';

/**
 * Pause policy per mode (§3 delivery modes; skills/forge-workflow gate table).
 * G6 always pauses: a person must sign off the release.
 */
export const GATE_POLICY: Readonly<Record<DeliveryMode, Readonly<Record<GateId, GatePolicy>>>> = {
  supervised: { G1: 'pause', G2: 'pause', G3: 'pause', G4: 'pause', G5: 'pause', G6: 'pause' },
  checkpoint: {
    G1: 'pause',
    G2: 'continue',
    G3: 'pause',
    G4: 'continue',
    G5: 'continue',
    G6: 'pause',
  },
  autopilot: {
    G1: 'continue',
    G2: 'continue',
    G3: 'continue',
    G4: 'continue',
    G5: 'continue_if_green',
    G6: 'pause',
  },
};

export interface GateContext {
  mode: DeliveryMode;
  lastSprintGreen: boolean;
  spentUsd: number;
  budgetUsd: number | null;
}

/** True when the gate may pass without a person in the current mode and situation. */
export function canAutoPass(gate: GateId, ctx: GateContext): boolean {
  const policy = GATE_POLICY[ctx.mode][gate];
  if (policy === 'pause') return false;
  if (policy === 'continue') return true;
  const budgetOk = ctx.budgetUsd === null || ctx.spentUsd < ctx.budgetUsd;
  return ctx.lastSprintGreen && budgetOk;
}
