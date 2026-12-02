import { query, type Options, type SDKMessage } from '@anthropic-ai/claude-agent-sdk';

import type { AgentRunner, AgentRunRequest, AgentRunResult } from './types.js';

export interface SdkRunnerOptions {
  /** The SprintForge plugin folder, so agents can load `forge:*` skills and the guard hooks run. */
  pluginDir: string;
  maxTurns?: number;
  /** Injected for tests; defaults to the Agent SDK's `query`. */
  queryFn?: typeof query;
}

/**
 * Runs a specialist through the Claude Agent SDK (§2.1): Claude Code's own system
 * prompt plus the agent definition appended, the agent's tool allow and deny lists,
 * its model, and the plugin loaded. Needs ANTHROPIC_API_KEY (or Bedrock/Vertex).
 */
export class SdkAgentRunner implements AgentRunner {
  private readonly options: SdkRunnerOptions;

  constructor(options: SdkRunnerOptions) {
    this.options = options;
  }

  buildOptions(request: AgentRunRequest): Options {
    const { agent } = request;
    return {
      cwd: request.cwd,
      systemPrompt: { type: 'preset', preset: 'claude_code', append: agent.prompt },
      ...(agent.model !== 'inherit' ? { model: agent.model } : {}),
      allowedTools: agent.tools,
      disallowedTools: agent.disallowedTools,
      permissionMode: 'acceptEdits',
      plugins: [{ type: 'local', path: this.options.pluginDir }],
      settingSources: ['project'],
      maxTurns: agent.maxTurns ?? this.options.maxTurns ?? 80,
      ...(request.maxBudgetUsd !== undefined ? { maxBudgetUsd: request.maxBudgetUsd } : {}),
    };
  }

  async run(request: AgentRunRequest): Promise<AgentRunResult> {
    const run = this.options.queryFn ?? query;
    let result: AgentRunResult = emptyResult('no result message from the Agent SDK');
    for await (const message of run({
      prompt: request.prompt,
      options: this.buildOptions(request),
    })) {
      if (message.type === 'result') result = fromResultMessage(message);
    }
    return result;
  }
}

function emptyResult(error: string | null): AgentRunResult {
  return {
    text: '',
    costUsd: 0,
    inputTokens: 0,
    outputTokens: 0,
    model: null,
    sessionId: null,
    error,
  };
}

type ResultMessage = Extract<SDKMessage, { type: 'result' }>;

/** Converts the SDK's final result message into our run result, summing per-model usage. */
export function fromResultMessage(message: ResultMessage): AgentRunResult {
  const models = Object.entries(message.modelUsage);
  const tokens = models.reduce(
    (sum, [, u]) => ({
      input: sum.input + u.inputTokens + u.cacheReadInputTokens + u.cacheCreationInputTokens,
      output: sum.output + u.outputTokens,
    }),
    { input: 0, output: 0 },
  );
  const success = message.subtype === 'success';
  return {
    text: success ? message.result : '',
    costUsd: message.total_cost_usd,
    inputTokens: tokens.input,
    outputTokens: tokens.output,
    model: models[0]?.[0] ?? null,
    sessionId: message.session_id,
    error: success ? null : `${message.subtype}: ${message.errors.join('; ') || 'no details'}`,
  };
}
