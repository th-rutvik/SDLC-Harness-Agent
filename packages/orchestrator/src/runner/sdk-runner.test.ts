import type { query } from '@anthropic-ai/claude-agent-sdk';
import type { AgentDefinition } from '@sprintforge/core';
import { describe, expect, it } from 'vitest';

import { fromResultMessage, SdkAgentRunner } from './sdk-runner.js';

const agent: AgentDefinition = {
  name: 'code-reviewer',
  description: 'Reviews code',
  model: 'opus',
  tools: ['Read', 'Grep', 'Bash', 'Skill'],
  disallowedTools: ['Agent', 'Edit', 'Write'],
  skills: [],
  isolation: null,
  maxTurns: null,
  prompt: 'You are the code-reviewer.',
  file: 'code-reviewer.md',
};

const resultMessage = {
  type: 'result',
  subtype: 'success',
  result: 'Done.\n```json\n{}\n```',
  total_cost_usd: 0.42,
  session_id: 'sess-1',
  modelUsage: {
    'claude-opus-5-5': {
      inputTokens: 100,
      outputTokens: 50,
      cacheReadInputTokens: 900,
      cacheCreationInputTokens: 0,
    },
  },
  errors: [],
};

describe('SdkAgentRunner', () => {
  it('maps the agent definition onto Agent SDK options', () => {
    const runner = new SdkAgentRunner({ pluginDir: '/plugins/forge' });
    const options = runner.buildOptions({ agent, prompt: 'Review', cwd: '/work', maxBudgetUsd: 2 });
    expect(options).toMatchObject({
      cwd: '/work',
      model: 'opus',
      systemPrompt: { type: 'preset', preset: 'claude_code', append: 'You are the code-reviewer.' },
      allowedTools: ['Read', 'Grep', 'Bash', 'Skill'],
      disallowedTools: ['Agent', 'Edit', 'Write'],
      plugins: [{ type: 'local', path: '/plugins/forge' }],
      maxBudgetUsd: 2,
      permissionMode: 'acceptEdits',
    });
  });

  it('leaves the model unset for "inherit"', () => {
    const options = new SdkAgentRunner({ pluginDir: '/p' }).buildOptions({
      agent: { ...agent, model: 'inherit' },
      prompt: '',
      cwd: '/w',
    });
    expect(options).not.toHaveProperty('model');
    expect(options).not.toHaveProperty('maxBudgetUsd');
  });

  it('streams the query and returns the final result with cost and tokens', async () => {
    const calls: unknown[] = [];
    const fakeQuery = ((params: unknown) => {
      calls.push(params);
      return (function* () {
        yield { type: 'system', subtype: 'init' };
        yield resultMessage;
      })();
    }) as unknown as typeof query;
    const runner = new SdkAgentRunner({ pluginDir: '/p', queryFn: fakeQuery });
    const result = await runner.run({ agent, prompt: 'Review BE-012', cwd: '/w' });
    expect(result).toEqual({
      text: resultMessage.result,
      costUsd: 0.42,
      inputTokens: 1000,
      outputTokens: 50,
      model: 'claude-opus-5-5',
      sessionId: 'sess-1',
      error: null,
    });
    expect(calls[0]).toMatchObject({ prompt: 'Review BE-012' });
  });

  it('reports SDK-level failures such as the budget cap', () => {
    const failed = fromResultMessage({
      ...resultMessage,
      subtype: 'error_max_budget_usd',
      errors: ['budget exceeded'],
    } as unknown as Parameters<typeof fromResultMessage>[0]);
    expect(failed).toMatchObject({
      text: '',
      costUsd: 0.42,
      error: 'error_max_budget_usd: budget exceeded',
    });
  });
});
