import type { SnapshotFrom, StateValue } from 'xstate';

import { GATE_STATE, type GateId } from './gates.js';
import type { ForgeMachine } from './machine.js';

export type ForgeStatus =
  'RUNNING' | 'AWAITING_APPROVAL' | 'BLOCKED' | 'BUDGET_PAUSED' | 'CHANGE_REQUEST';

export interface StateDescription {
  /** Main-flow state, e.g. "PRD_REVIEW" or "SPRINT". Cross-cutting states report where flow paused. */
  state: string;
  /** Sprint sub-state such as "BUILD", when in a sprint. */
  sprintPhase: string | null;
  sprint: number | null;
  status: ForgeStatus;
  pendingGate: GateId | null;
}

const CROSS_CUTTING: Readonly<Record<string, ForgeStatus>> = {
  BLOCKED: 'BLOCKED',
  BUDGET_PAUSED: 'BUDGET_PAUSED',
  CHANGE_REQUEST: 'CHANGE_REQUEST',
};

const GATE_BY_STATE = new Map<string, GateId>([
  ...Object.entries(GATE_STATE).map(([gate, state]) => [state, gate as GateId] as const),
  ['HOTFIX_RELEASE', 'G6'],
]);

/** Flattens a nested state value into a list of state names, outermost first. */
export function statePath(value: StateValue): string[] {
  if (typeof value === 'string') return [value];
  const [key, child] = Object.entries(value)[0] ?? [];
  if (key === undefined || child === undefined) return [];
  return [key, ...statePath(child)];
}

function gateFromPath(path: readonly string[]): GateId | null {
  if (path.at(-1) !== 'awaiting') return null;
  return GATE_BY_STATE.get(path.at(-2) ?? '') ?? null;
}

/** A stable, flat description of where a run is, for state.json and the dashboard. */
export function describeSnapshot(snapshot: SnapshotFrom<ForgeMachine>): StateDescription {
  const path = statePath(snapshot.value);
  const top = path[0] ?? '';
  const crossCutting = CROSS_CUTTING[top];
  const flowPath = top === 'flow' ? path.slice(1) : [];
  const state = crossCutting ? top : (flowPath[0] ?? top);
  const sprintPhase = flowPath[0] === 'SPRINT' ? (flowPath[1] ?? null) : null;
  const pendingGate = gateFromPath(flowPath);

  return {
    state,
    sprintPhase,
    sprint: snapshot.context.sprint,
    status: crossCutting ?? (pendingGate ? 'AWAITING_APPROVAL' : 'RUNNING'),
    pendingGate,
  };
}
