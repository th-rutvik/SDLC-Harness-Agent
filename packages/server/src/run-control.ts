import { access } from 'node:fs/promises';
import { join } from 'node:path';

import { forgePaths, type GateId, type Intake, type StateDescription } from '@sprintforge/core';
import {
  buildIntake,
  gateSummary,
  HeadlessInteraction,
  Orchestrator,
  recordAssumption,
  decideProposedChange,
  runChangeRequest,
  type AgentRunner,
  type ChangeDecision,
  type CommandRunner,
  type IntakeInput,
  type RunOutcome,
} from '@sprintforge/orchestrator';

export interface RunControlOptions {
  root: string;
  pluginDir: string;
  makeRunner: (pluginDir: string) => AgentRunner;
  now?: () => Date;
  commandRunner?: CommandRunner;
}

/** Told when a run stops at a gate (Slack posts approval buttons from this). */
export type GateListener = (gate: GateId, summary: string) => void | Promise<void>;

export interface RunStatus {
  project: boolean;
  running: boolean;
  state: StateDescription | null;
  mode: Intake['mode'] | null;
  spentUsd: number;
  lastOutcome: RunOutcome | null;
  lastError: string | null;
}

export class ConflictError extends Error {}

/**
 * Owns one project's Orchestrator for the server. `run()` happens in the background, so
 * requests return at once; gates never auto-approve here (a person approves through the
 * dashboard, Slack or the CLI). Only one action changes the project at a time.
 */
export class RunControl {
  private readonly options: RunControlOptions;
  private forge: Orchestrator | null = null;
  private running: Promise<void> | null = null;
  private lastOutcome: RunOutcome | null = null;
  private lastError: string | null = null;
  private readonly gateListeners: GateListener[] = [];

  constructor(options: RunControlOptions) {
    this.options = options;
  }

  get root(): string {
    return this.options.root;
  }

  get pluginDir(): string {
    return this.options.pluginDir;
  }

  onGate(listener: GateListener): void {
    this.gateListeners.push(listener);
  }

  /** Opens an existing project (state.json present), if any. */
  async load(): Promise<void> {
    const exists = await access(join(this.options.root, forgePaths.state)).then(
      () => true,
      () => false,
    );
    if (exists) this.forge = await Orchestrator.resume(this.orchestratorOptions());
  }

  status(): RunStatus {
    return {
      project: this.forge !== null,
      running: this.running !== null,
      state: this.forge?.state ?? null,
      mode: this.forge?.project.intake.mode ?? null,
      spentUsd: this.forge?.spentUsd ?? 0,
      lastOutcome: this.lastOutcome,
      lastError: this.lastError,
    };
  }

  async start(input: Omit<IntakeInput, 'root' | 'now'>): Promise<void> {
    if (this.forge) throw new ConflictError('This folder already has a project. Resume it.');
    const now = this.options.now ?? (() => new Date());
    const { intake, assumptions } = buildIntake({ ...input, root: this.options.root, now: now() });
    this.forge = await Orchestrator.start({ ...this.orchestratorOptions(), intake });
    for (const a of assumptions)
      await recordAssumption(this.forge.project, 'orchestrator', 'intake', a);
    this.kick();
  }

  resume(): void {
    this.requireIdle();
    this.kick();
  }

  /** Stops after the current step. */
  pause(): void {
    this.requireForge().requestPause();
  }

  /** Approves the gate, then keeps running in the background. */
  approve(gate: GateId, by: string): void {
    const forge = this.requireGate(gate);
    this.kick(async () => {
      await forge.approve(by);
      return forge.run();
    });
  }

  /**
   * "Request changes" at a gate becomes a change request applied now (§13.2); the run then
   * returns to the same gate with the updated artifacts.
   */
  requestChanges(gate: GateId, feedback: string, by: string): void {
    const forge = this.requireGate(gate);
    this.kick(async () => {
      await runChangeRequest(forge, feedback, { decision: 'approve_now', requestedBy: by });
      return forge.run();
    });
  }

  /** A change request from the dashboard; the change-manager analyzes it in the background. */
  changeRequest(request: string, by: string, decision?: ChangeDecision): void {
    const forge = this.requireIdle();
    this.kick(async () => {
      const outcome = await runChangeRequest(forge, request, {
        requestedBy: by,
        ...(decision ? { decision } : {}),
      });
      return outcome.status === 'proposed' ? null : forge.run();
    });
  }

  /** A person's decision on a proposed CR. */
  decideChange(cr: string, decision: ChangeDecision): void {
    const forge = this.requireIdle();
    this.kick(async () => {
      await decideProposedChange(forge, cr, decision);
      return forge.run();
    });
  }

  async setMode(mode: Intake['mode']): Promise<void> {
    await this.requireIdle().setMode(mode);
  }

  async setBudget(budgetUsd: number | null): Promise<void> {
    await this.requireIdle().setBudget(budgetUsd);
  }

  async pendingGateSummary(): Promise<{ gate: GateId; summary: string } | null> {
    const forge = this.forge;
    const gate = forge?.state.pendingGate;
    if (!forge || !gate) return null;
    return { gate, summary: await gateSummary(forge.project, gate, forge.state.sprint) };
  }

  /** Resolves when the background run (if any) stops. Used by tests and shutdown. */
  async idle(): Promise<void> {
    await this.running;
  }

  requireForge(): Orchestrator {
    if (!this.forge) throw new ConflictError('No project yet. Start one first.');
    return this.forge;
  }

  private requireGate(gate: GateId): Orchestrator {
    const forge = this.requireIdle();
    if (forge.state.pendingGate !== gate)
      throw new ConflictError(
        `${gate} is not waiting (pending: ${forge.state.pendingGate ?? 'none'})`,
      );
    return forge;
  }

  private requireIdle(): Orchestrator {
    const forge = this.requireForge();
    if (this.running) throw new ConflictError('A run is in progress. Pause it first.');
    return forge;
  }

  /** Runs `task` (default: the pipeline) in the background; one at a time. */
  private kick(task?: () => Promise<RunOutcome | null>): void {
    const forge = this.requireForge();
    if (this.running) return;
    this.lastError = null;
    this.running = (task ?? (() => forge.run()))()
      .then(async (outcome) => {
        if (!outcome) return;
        this.lastOutcome = outcome;
        if (outcome.status === 'awaiting_gate') await this.notifyGate(outcome.gate);
      })
      .catch((error: unknown) => {
        this.lastError = error instanceof Error ? error.message : String(error);
      })
      .finally(() => {
        this.running = null;
      });
  }

  private async notifyGate(gate: GateId): Promise<void> {
    const pending = await this.pendingGateSummary();
    for (const listener of this.gateListeners) {
      await Promise.resolve(listener(gate, pending?.summary ?? gate)).catch((error: unknown) => {
        this.lastError = `gate notification failed: ${error instanceof Error ? error.message : String(error)}`;
      });
    }
  }

  private orchestratorOptions() {
    const { root, pluginDir, now, commandRunner } = this.options;
    return {
      root,
      pluginDir,
      runner: this.options.makeRunner(pluginDir),
      interaction: new HeadlessInteraction({ approveGates: false }),
      ...(now ? { now } : {}),
      ...(commandRunner ? { commandRunner } : {}),
    };
  }
}
