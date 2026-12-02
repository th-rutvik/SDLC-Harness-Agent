import { appendUsage, runWithValidation, type AgentResult } from '@sprintforge/core';

import type { Interaction, Question } from './interaction.js';
import { recordAssumption, type Project } from './project.js';
import type { AgentRunner } from './runner/types.js';

export interface TaskSpec {
  agent: string;
  mode?: string;
  task: string;
  inputs: string[];
  outputs: string[];
  template?: string;
  context?: Record<string, unknown>;
  /** Folder the agent works in (a ticket worktree); defaults to the project root. */
  cwd?: string;
  /** Extra text appended to the prompt (e.g. dev-test or review feedback). */
  feedback?: string;
}

export interface DelegateDeps {
  project: Project;
  runner: AgentRunner;
  interaction: Interaction;
  /** Reports spend to the state machine. */
  onUsage: (costUsd: number) => void;
  /** Budget left for this run in USD; null when unlimited. */
  budgetLeft: () => number | null;
  sprint?: number | null;
  ticket?: string | null;
}

export class EscalationError extends Error {
  readonly agent: string;
  readonly reasons: readonly string[];
  constructor(agent: string, reasons: readonly string[]) {
    super(`${agent} needs a person: ${reasons.join('; ')}`);
    this.agent = agent;
    this.reasons = reasons;
  }
}

const MAX_QUESTION_ROUNDS = 4;

/** The delegation prompt from skills/forge-workflow ("Delegating to an agent"). */
function answerLines(
  answers: Readonly<Record<string, string>>,
  assumed: readonly string[],
): string[] {
  if (Object.keys(answers).length === 0 && assumed.length === 0) return [];
  return [
    '',
    '**Answers to your earlier questions:**',
    ...Object.entries(answers).map(([id, answer]) => `- ${id}: ${answer}`),
    ...assumed.map((a) => `- ${a}`),
  ];
}

export function buildPrompt(
  spec: TaskSpec,
  answers: Readonly<Record<string, string>>,
  assumed: readonly string[],
): string {
  const lines = [
    `**Task${spec.mode ? ' (mode: ' + spec.mode + ')' : ''}:** ${spec.task}`,
    '',
    '**Inputs:**',
    ...(spec.inputs.length > 0 ? spec.inputs.map((i) => `- ${i}`) : ['- (none)']),
    '',
    '**Outputs:**',
    ...spec.outputs.map((o) => `- ${o}`),
  ];
  if (spec.template) lines.push('', `**Template:** ${spec.template}`);
  if (spec.context && Object.keys(spec.context).length > 0) {
    lines.push('', '**Context:**', '```json', JSON.stringify(spec.context, null, 2), '```');
  }
  lines.push(...answerLines(answers, assumed));
  if (spec.feedback) lines.push('', spec.feedback);
  lines.push(
    '',
    '**Return:** finish with the JSON result described in the forge:agent-result-contract skill.',
  );
  return lines.join('\n');
}

/**
 * Runs a specialist: validates its result (retry ×2, then escalate), records usage,
 * and resolves `blocked` results by asking the person or recording assumptions.
 */
export async function delegate(deps: DelegateDeps, spec: TaskSpec): Promise<AgentResult> {
  const agent = deps.project.agents.get(spec.agent);
  if (!agent) throw new Error(`Unknown agent "${spec.agent}"`);
  const answers: Record<string, string> = {};
  const assumed: string[] = [];

  for (let round = 1; round <= MAX_QUESTION_ROUNDS; round++) {
    const basePrompt = buildPrompt(spec, answers, assumed);
    const outcome = await runWithValidation(
      spec.agent,
      async (_attempt, feedback) => {
        const remaining = deps.budgetLeft();
        const run = await deps.runner.run({
          agent,
          prompt: feedback ? `${basePrompt}\n\n${feedback}` : basePrompt,
          cwd: spec.cwd ?? deps.project.root,
          ...(remaining !== null ? { maxBudgetUsd: remaining } : {}),
        });
        await recordRun(
          deps,
          spec.agent,
          run.costUsd,
          run.inputTokens,
          run.outputTokens,
          run.model,
        );
        if (run.error) throw new EscalationError(spec.agent, [run.error]);
        return run.text;
      },
      deps.project.config.maxSchemaRetries,
    );
    if (outcome.status === 'escalate') throw new EscalationError(spec.agent, outcome.errors);
    const result = outcome.result;
    if (result.status === 'failed') throw new EscalationError(spec.agent, [result.summary]);
    if (result.status === 'done') return result;
    await resolveQuestions(deps, spec.agent, result, answers, assumed);
  }
  throw new EscalationError(spec.agent, [
    `still blocked after ${MAX_QUESTION_ROUNDS} rounds of questions`,
  ]);
}

async function recordRun(
  deps: DelegateDeps,
  agent: string,
  costUsd: number,
  inputTokens: number,
  outputTokens: number,
  model: string | null,
): Promise<void> {
  await appendUsage(deps.project.root, {
    at: deps.project.now().toISOString(),
    agent,
    model,
    ticket: deps.ticket ?? null,
    sprint: deps.sprint ?? null,
    inputTokens,
    outputTokens,
    costUsd,
    estimated: false,
  });
  deps.onUsage(costUsd);
}

async function resolveQuestions(
  deps: DelegateDeps,
  agent: string,
  result: AgentResult,
  answers: Record<string, string>,
  assumed: string[],
): Promise<void> {
  const questions: Question[] = result.questions.map((q) => ({ ...q, agent }));
  const given = await deps.interaction.ask(questions);
  for (const q of questions) {
    const answer = given[q.id];
    if (answer !== undefined) {
      answers[q.id] = answer;
      continue;
    }
    const assumption = `${q.question} → no answer available; choose the most reasonable option${
      q.options.length > 0 ? ` (default: ${q.options[0] ?? ''})` : ''
    } and record it in assumptions`;
    assumed.push(`${q.id}: ${assumption}`);
    await recordAssumption(deps.project, agent, q.id, assumption);
  }
}
