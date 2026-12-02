import type { AgentRunner, AgentRunRequest, AgentRunResult } from './types.js';

/** What a scripted agent does: write files (relative to cwd), then reply. */
export interface ScriptedTurn {
  files?: Record<string, string>;
  /** The JSON result envelope; it is wrapped in a ```json block. */
  result?: unknown;
  /** Raw reply text, used instead of `result` (e.g. to simulate invalid output). */
  text?: string;
  costUsd?: number;
}

export type ScriptedHandler = (
  request: AgentRunRequest,
  call: number,
) => ScriptedTurn | Promise<ScriptedTurn>;

/**
 * A deterministic AgentRunner for tests and dry runs: each agent is a function
 * that writes files and returns a result, like a real specialist would.
 */
export class ScriptedRunner implements AgentRunner {
  readonly calls: { agent: string; prompt: string }[] = [];
  private readonly handlers: Readonly<Record<string, ScriptedHandler>>;
  private readonly writeFile: (cwd: string, path: string, content: string) => Promise<void>;

  constructor(
    handlers: Readonly<Record<string, ScriptedHandler>>,
    writeFile: (cwd: string, path: string, content: string) => Promise<void>,
  ) {
    this.handlers = handlers;
    this.writeFile = writeFile;
  }

  async run(request: AgentRunRequest): Promise<AgentRunResult> {
    const name = request.agent.name;
    const handler = this.handlers[name];
    if (!handler) throw new Error(`ScriptedRunner has no handler for agent "${name}"`);
    const call = this.calls.filter((c) => c.agent === name).length + 1;
    this.calls.push({ agent: name, prompt: request.prompt });

    const turn = await handler(request, call);
    for (const [path, content] of Object.entries(turn.files ?? {})) {
      await this.writeFile(request.cwd, path, content);
    }
    const text =
      turn.text ?? `Done.\n\n\`\`\`json\n${JSON.stringify(turn.result, null, 2)}\n\`\`\``;
    return {
      text,
      costUsd: turn.costUsd ?? 0.01,
      inputTokens: 1000,
      outputTokens: 200,
      model: request.agent.model,
      sessionId: `scripted-${name}-${String(call)}`,
      error: null,
    };
  }
}
