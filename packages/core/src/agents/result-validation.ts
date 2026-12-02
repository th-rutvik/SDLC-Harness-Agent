import type { z } from 'zod';

import {
  AgentDataSchemas,
  AgentResultWithRulesSchema,
  type AgentResult,
} from '../schemas/agent-result.js';

export type ValidationOutcome = { ok: true; result: AgentResult } | { ok: false; errors: string[] };

const OPEN_FENCE = '```json';
const CLOSE_FENCE = '\n```';

/** Returns the text of the last fenced ```json block, or null. Linear scan, no regex backtracking. */
export function extractLastJsonBlock(text: string): string | null {
  const open = text.lastIndexOf(OPEN_FENCE);
  if (open === -1) return null;
  const contentStart = text.indexOf('\n', open + OPEN_FENCE.length);
  if (contentStart === -1) return null;
  const close = text.indexOf(CLOSE_FENCE, contentStart);
  if (close === -1) return null;
  return text.slice(contentStart + 1, close);
}

function issues(error: z.ZodError, prefix = ''): string[] {
  return error.issues.map((i) => `${prefix}${i.path.join('.') || '(root)'}: ${i.message}`);
}

/** Validates an agent's final reply against the result contract and its role-specific data schema. */
export function validateAgentReply(agent: string, reply: string): ValidationOutcome {
  const block = extractLastJsonBlock(reply);
  if (block === null)
    return { ok: false, errors: ['no ```json result block found at the end of the reply'] };

  let raw: unknown;
  try {
    raw = JSON.parse(block);
  } catch (e) {
    return { ok: false, errors: [`result block is not valid JSON: ${(e as Error).message}`] };
  }

  const envelope = AgentResultWithRulesSchema.safeParse(raw);
  if (!envelope.success) return { ok: false, errors: issues(envelope.error) };
  if (envelope.data.agent !== agent) {
    return { ok: false, errors: [`agent is "${envelope.data.agent}", expected "${agent}"`] };
  }

  const dataSchema = AgentDataSchemas[agent];
  if (dataSchema && envelope.data.status === 'done') {
    const data = dataSchema.safeParse(envelope.data.data);
    if (!data.success) return { ok: false, errors: issues(data.error, 'data.') };
  }
  return { ok: true, result: envelope.data };
}

export type InvokeAgent = (attempt: number, feedback: string | null) => Promise<string>;

export type RunOutcome =
  | { status: 'ok'; result: AgentResult; attempts: number }
  | { status: 'escalate'; errors: string[]; attempts: number };

/**
 * Runs an agent and validates its result. Invalid output is retried up to
 * `maxRetries` times with the errors as feedback, then escalated (§2.4).
 */
export async function runWithValidation(
  agent: string,
  invoke: InvokeAgent,
  maxRetries = 2,
): Promise<RunOutcome> {
  let feedback: string | null = null;
  let errors: string[] = [];
  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    const outcome = validateAgentReply(agent, await invoke(attempt, feedback));
    if (outcome.ok) return { status: 'ok', result: outcome.result, attempts: attempt };
    errors = outcome.errors;
    feedback = `Your result did not match the contract. Fix these and reply again with the full JSON block:\n- ${errors.join('\n- ')}`;
  }
  return { status: 'escalate', errors, attempts: maxRetries + 1 };
}
