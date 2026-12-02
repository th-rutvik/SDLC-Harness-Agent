import { createActor, type Actor, type Snapshot } from 'xstate';
import { z } from 'zod';

import { DeliveryModeSchema } from '../schemas/common.js';
import { describeSnapshot, type StateDescription } from './describe.js';
import { forgeMachine, type ForgeInput, type ForgeMachine } from './machine.js';

/** `.forge/state.json`: a readable summary plus the persisted XState snapshot. */
export const StateFileSchema = z.object({
  schemaVersion: z.literal(1),
  state: z.string().min(1),
  sprintPhase: z.string().nullable(),
  sprint: z.number().int().nullable(),
  status: z.enum(['RUNNING', 'AWAITING_APPROVAL', 'BLOCKED', 'BUDGET_PAUSED', 'CHANGE_REQUEST']),
  pendingGate: z.string().nullable(),
  mode: DeliveryModeSchema,
  updatedAt: z.iso.datetime({ offset: true }),
  snapshot: z.record(z.string(), z.unknown()),
});
export type StateFile = z.infer<typeof StateFileSchema>;

export type ForgeActor = Actor<ForgeMachine>;

/** Starts a new run at INTAKE. */
export function createForgeActor(input: ForgeInput): ForgeActor {
  return createActor(forgeMachine, { input }).start();
}

/** Serializes the actor for `.forge/state.json`. */
export function toStateFile(actor: ForgeActor, now: Date = new Date()): StateFile {
  const snapshot = actor.getSnapshot();
  const description: StateDescription = describeSnapshot(snapshot);
  return {
    schemaVersion: 1,
    ...description,
    mode: snapshot.context.mode,
    updatedAt: now.toISOString(),
    snapshot: actor.getPersistedSnapshot(),
  };
}

/** Restores a run from `.forge/state.json` content. Throws if the file is invalid. */
export function restoreForgeActor(file: unknown): ForgeActor {
  const parsed = StateFileSchema.parse(file);
  const snapshot = parsed.snapshot as unknown as Snapshot<unknown>;
  return createActor(forgeMachine, { snapshot, input: { mode: parsed.mode } }).start();
}
