import { relative, resolve } from 'node:path';

import { IntakeSchema, type DeliveryMode, type Intake } from '@sprintforge/core';
import { kindOf } from '@sprintforge/parsers';

export interface IntakeInput {
  root: string;
  summary?: string;
  docs?: readonly string[];
  idea?: string;
  existingRepo?: string;
  mode?: DeliveryMode;
  aiBudgetUsd?: number;
  sprintCapacity?: number;
  now?: Date;
}

export interface BuiltIntake {
  intake: Intake;
  /** Defaults chosen because the person did not say (logged to ASSUMPTIONS.md by the caller). */
  assumptions: string[];
}

/** Builds a valid intake from CLI flags, filling defaults and listing what was assumed. */
export function buildIntake(input: IntakeInput): BuiltIntake {
  const docs = (input.docs ?? []).map((d) => resolve(input.root, d));
  if (docs.length === 0 && !input.idea) throw new Error('Give at least one --doc or an --idea.');
  const assumptions = defaultsAssumed(input);
  const intake = IntakeSchema.parse({
    schemaVersion: 1,
    version: '1.0.0',
    createdAt: (input.now ?? new Date()).toISOString(),
    summary: summaryOf(input, docs),
    inputType: docs.length > 0 ? 'document' : 'idea',
    documents: docs.map((d) => ({ path: relative(input.root, d), kind: kindOf(d) ?? 'unknown' })),
    ...projectFields(input),
    integrations: {},
    answeredBy: assumptions.length > 0 ? 'assumption' : 'user',
  });
  return { intake, assumptions };
}

function defaultsAssumed(input: IntakeInput): string[] {
  const assumptions: string[] = [];
  if (!input.mode) assumptions.push('delivery mode not given → supervised');
  if (!input.aiBudgetUsd) assumptions.push('AI budget not given → $50 per run');
  return assumptions;
}

function summaryOf(input: IntakeInput, docs: readonly string[]): string {
  return (
    input.summary ??
    input.idea?.slice(0, 200) ??
    `Project from ${docs.map((d) => relative(input.root, d)).join(', ')}`
  );
}

function projectFields(input: IntakeInput) {
  return {
    idea: input.idea ?? null,
    projectType: input.existingRepo ? 'existing' : 'new',
    existingRepo: input.existingRepo ?? null,
    mode: input.mode ?? 'supervised',
    constraints: {
      aiBudgetUsd: input.aiBudgetUsd ?? 50,
      sprintCapacity: input.sprintCapacity ?? 20,
    },
  };
}
