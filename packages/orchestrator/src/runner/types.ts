import type { AgentDefinition } from '@sprintforge/core';

export interface AgentRunRequest {
  agent: AgentDefinition;
  /** The task prompt (the user turn); the agent definition is the system prompt. */
  prompt: string;
  /** Project root the agent works in. */
  cwd: string;
  /** Hard cap for this one run, from the remaining budget. */
  maxBudgetUsd?: number;
}

export interface AgentRunResult {
  /** The agent's final reply text (ends with its JSON result block). */
  text: string;
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  model: string | null;
  sessionId: string | null;
  /** Set when the run itself failed (max turns, budget, crash), as opposed to a "failed" result. */
  error: string | null;
}

/** Runs one specialist agent. The SDK runner is used for real runs; tests use a scripted runner. */
export interface AgentRunner {
  run(request: AgentRunRequest): Promise<AgentRunResult>;
}
