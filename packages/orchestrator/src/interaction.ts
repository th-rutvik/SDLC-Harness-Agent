import type { GateId } from '@sprintforge/core';

export interface Question {
  id: string;
  question: string;
  options: string[];
  blocking: boolean;
  agent: string;
}

export type GateDecision = 'approve' | 'request_changes' | 'pause';

/**
 * How the Orchestrator talks to a person. The CLI implements it with prompts;
 * headless runs (CI, --yes) answer nothing and log assumptions instead.
 */
export interface Interaction {
  /** Returns answers keyed by question id. A missing answer means "make an assumption". */
  ask(questions: readonly Question[]): Promise<Record<string, string>>;
  decideGate(gate: GateId, summary: string): Promise<GateDecision>;
  info(message: string): void;
}

/**
 * Headless: no questions answered; gates approved only when `approveGates` is set.
 * G6 (release) is never approved without a person, whatever the setting (§17).
 */
export class HeadlessInteraction implements Interaction {
  readonly messages: string[] = [];
  private readonly approveGates: boolean;

  constructor(options: { approveGates: boolean }) {
    this.approveGates = options.approveGates;
  }

  ask(): Promise<Record<string, string>> {
    return Promise.resolve({});
  }

  decideGate(gate: GateId): Promise<GateDecision> {
    return Promise.resolve(this.approveGates && gate !== 'G6' ? 'approve' : 'pause');
  }

  info(message: string): void {
    this.messages.push(message);
  }
}
