import { access } from 'node:fs/promises';
import { join } from 'node:path';

import {
  appendEvent,
  createForgeActor,
  describeSnapshot,
  forgePaths,
  freezeBaseline,
  isoDate,
  listBaselines,
  restoreForgeActor,
  toStateFile,
  type ForgeActor,
  type ForgeConfig,
  type ForgeMachineEvent,
  type GateId,
  type Intake,
  type StateDescription,
} from '@sprintforge/core';

import { EscalationError, type DelegateDeps } from './delegate.js';
import { gateSummary } from './gate-summary.js';
import type { Interaction } from './interaction.js';
import { finishRelease } from './release.js';
import { initProject, openProject, readJsonFile, writeJsonFile, type Project } from './project.js';
import type { AgentRunner } from './runner/types.js';
import type { SprintContext } from './sprint/context.js';
import type { CommandRunner } from './sprint/dev-test.js';
import { loadSprintRun } from './sprint/sprint-run.js';
import { SPRINT_STEPS } from './sprint/steps.js';
import { WorktreeManager } from './sprint/worktrees.js';
import { STEPS } from './steps/steps.js';

export type RunOutcome =
  | { status: 'awaiting_gate'; gate: GateId }
  | { status: 'change_requested'; gate: GateId }
  | { status: 'reached_sprint'; sprint: number }
  | { status: 'blocked'; reason: string }
  | { status: 'budget_paused'; spentUsd: number }
  | { status: 'maintenance' }
  | { status: 'paused' };

export interface OrchestratorOptions {
  root: string;
  pluginDir: string;
  runner: AgentRunner;
  interaction: Interaction;
  now?: () => Date;
  /** Stop when sprints begin (the Phase 5 "reach G4" behavior). */
  stopAtSprints?: boolean;
  /** Runs dev-test commands; tests inject a fake. */
  commandRunner?: CommandRunner;
}

/** States whose NEXT passes straight through a gate when the mode allows it. */
const GATE_AFTER: Readonly<Record<string, GateId>> = {
  DISCOVERY: 'G1',
  STACK_PROPOSAL: 'G2',
  ARCHITECTURE: 'G3',
  BACKLOG: 'G4',
};

/**
 * The Orchestrator runtime (§2.1, build-plan Phase 5): drives the state machine,
 * runs each state's step through the agents, handles gates, persists state.json,
 * logs events and commits `.forge/` on every transition.
 */
export class Orchestrator {
  readonly project: Project;
  private readonly actor: ForgeActor;
  private readonly options: OrchestratorOptions;

  private constructor(project: Project, actor: ForgeActor, options: OrchestratorOptions) {
    this.project = project;
    this.actor = actor;
    this.options = options;
  }

  static async start(
    options: OrchestratorOptions & { intake: Intake; config?: Partial<ForgeConfig> },
  ): Promise<Orchestrator> {
    if (await exists(join(options.root, forgePaths.state))) {
      throw new Error('This project already has .forge/state.json. Use "sprintforge resume".');
    }
    await initProject(options.root, options.intake, options.config);
    const project = await openProject(options.root, options.pluginDir, options.now);
    const actor = createForgeActor({
      mode: project.intake.mode,
      existingCodebase: project.intake.projectType === 'existing',
      budgetUsd: project.intake.constraints.aiBudgetUsd ?? project.config.budgets.runUsd,
      maxReviewLoops: project.config.maxReviewLoops,
    });
    const orchestrator = new Orchestrator(project, actor, options);
    await orchestrator.persist('forge(INTAKE): run started');
    return orchestrator;
  }

  static async resume(options: OrchestratorOptions): Promise<Orchestrator> {
    const project = await openProject(options.root, options.pluginDir, options.now);
    const actor = restoreForgeActor(await readJsonFile(join(options.root, forgePaths.state)));
    return new Orchestrator(project, actor, options);
  }

  get state(): StateDescription {
    return describeSnapshot(this.actor.getSnapshot());
  }

  get spentUsd(): number {
    return this.actor.getSnapshot().context.spentUsd;
  }

  /** Runs states until something needs a person, the budget runs out, or sprints begin. */
  async run(): Promise<RunOutcome> {
    this.pauseRequested = false;
    for (;;) {
      if (this.isPauseRequested()) return { status: 'paused' };
      const stop = await this.handleStops();
      if (stop === 'again') continue;
      if (stop) return stop;
      const outcome = await this.runCurrentStep();
      if (outcome) return outcome;
    }
  }

  private pauseRequested = false;

  /** Asks a running `run()` to stop after the current step (dashboard "Pause"). */
  requestPause(): void {
    this.pauseRequested = true;
  }

  private isPauseRequested(): boolean {
    return this.pauseRequested;
  }

  /** Approves the pending gate (also used by `sprintforge approve`). */
  async approve(by = 'user'): Promise<void> {
    const gate = this.state.pendingGate;
    if (!gate) throw new Error(`Nothing to approve: state is ${this.state.state}`);
    await this.freeze(gate);
    // G6: tag (and merge a hotfix) first, so a failure leaves the gate waiting.
    const tag = gate === 'G6' ? await finishRelease(this.project) : null;
    const summary = tag ? `${gate} approved; ${tag} tagged` : `${gate} approved`;
    await this.transition({ type: 'APPROVE' }, summary, by, { gate, decision: 'approved' });
  }

  /** Sets a new run budget (`/forge:budget`); resumes a budget pause if money is left. */
  async setBudget(budgetUsd: number | null): Promise<void> {
    const amount = budgetUsd === null ? 'unlimited' : '$' + String(budgetUsd);
    await this.transition({ type: 'SET_BUDGET', budgetUsd }, `budget → ${amount}`, 'user');
  }

  /** Changes the delivery mode (`/forge:mode`). */
  /** For flows outside the main loop (change requests): agent access and logged transitions. */
  delegateDeps(): DelegateDeps {
    return this.deps();
  }

  async send(event: ForgeMachineEvent, summary: string, by: string): Promise<void> {
    await this.transition(event, summary, by);
  }

  async setMode(mode: Intake['mode']): Promise<void> {
    await this.transition({ type: 'SET_MODE', mode }, `mode → ${mode}`, 'user');
  }

  /** A RunOutcome to stop with, 'again' after a state change (re-check), or null to run the step. */
  private async handleStops(): Promise<RunOutcome | 'again' | null> {
    const s = this.state;
    if (s.status === 'BLOCKED')
      return {
        status: 'blocked',
        reason: this.actor.getSnapshot().context.blockedReason ?? 'blocked',
      };
    if (s.status === 'BUDGET_PAUSED') return { status: 'budget_paused', spentUsd: this.spentUsd };
    if (s.state === 'SPRINT' && this.options.stopAtSprints)
      return { status: 'reached_sprint', sprint: s.sprint ?? 0 };
    if (s.state === 'MAINTENANCE') return { status: 'maintenance' };
    if (!s.pendingGate) return null;
    return this.handleGate(s.pendingGate);
  }

  private async handleGate(gate: GateId): Promise<RunOutcome | 'again'> {
    const decision = await this.options.interaction.decideGate(
      gate,
      await gateSummary(this.project, gate, this.state.sprint),
    );
    if (decision === 'pause') return { status: 'awaiting_gate', gate };
    if (decision === 'approve') {
      await this.approve('user');
      return 'again';
    }
    await this.transition({ type: 'REQUEST_CHANGES' }, `${gate}: changes requested`, 'user', {
      gate,
      decision: 'changes_requested',
    });
    return { status: 'change_requested', gate };
  }

  private async runCurrentStep(): Promise<RunOutcome | null> {
    const s = this.state;
    if (s.state === 'INTAKE') {
      await this.transition({ type: 'NEXT' }, 'intake recorded', 'orchestrator');
      return null;
    }
    if (s.state === 'SPRINT') return this.runSprintStep(s.sprint ?? 0, s.sprintPhase ?? '');
    const step = STEPS[s.state];
    if (!step) {
      await this.transition(
        { type: 'BLOCK', reason: `no step for ${s.state}` },
        'blocked',
        'orchestrator',
      );
      return { status: 'blocked', reason: `no step for ${s.state}` };
    }
    try {
      const result = await step(this.deps());
      if (this.state.status === 'BUDGET_PAUSED')
        return { status: 'budget_paused', spentUsd: this.spentUsd };
      if (result.totalSprints !== undefined)
        this.actor.send({ type: 'SET_PLAN', totalSprints: result.totalSprints });
      await this.transition({ type: 'NEXT' }, result.summary, 'orchestrator');
      return null;
    } catch (error) {
      if (!(error instanceof EscalationError)) throw error;
      await this.transition({ type: 'BLOCK', reason: error.message }, error.message, error.agent);
      return { status: 'blocked', reason: error.message };
    }
  }

  private async runSprintStep(sprint: number, phase: string): Promise<RunOutcome | null> {
    const step = SPRINT_STEPS[phase];
    if (!step) return null; // SPRINT_REVIEW is a gate, handled in handleStops
    const run = await loadSprintRun(this.project.root, sprint);
    const worktrees = new WorktreeManager(
      this.project.root,
      await this.project.git.currentBranch(),
    );
    await worktrees.ignoreWorktrees();
    const ctx: SprintContext = {
      deps: this.deps(),
      run,
      worktrees,
      ...(this.options.commandRunner ? { commandRunner: this.options.commandRunner } : {}),
    };
    try {
      const result = await step(ctx);
      if (this.state.status === 'BUDGET_PAUSED')
        return { status: 'budget_paused', spentUsd: this.spentUsd };
      await this.transition(result.event, result.summary, 'orchestrator');
      return null;
    } catch (error) {
      if (!(error instanceof EscalationError)) throw error;
      await this.transition({ type: 'BLOCK', reason: error.message }, error.message, error.agent);
      return { status: 'blocked', reason: error.message };
    }
  }

  private deps(): DelegateDeps {
    return {
      project: this.project,
      runner: this.options.runner,
      interaction: this.options.interaction,
      onUsage: (costUsd) => {
        if (costUsd > 0) this.actor.send({ type: 'USAGE', costUsd });
      },
      budgetLeft: () => {
        const { budgetUsd, spentUsd } = this.actor.getSnapshot().context;
        return budgetUsd === null ? null : Math.max(0, budgetUsd - spentUsd);
      },
      sprint: this.state.sprint,
    };
  }

  private async transition(
    event: ForgeMachineEvent,
    summary: string,
    by: string,
    gateInfo?: { gate: GateId; decision: 'approved' | 'changes_requested' },
  ): Promise<void> {
    const before = this.state;
    this.actor.send(event);
    const after = this.state;
    const autoGate = event.type === 'NEXT' ? autoPassedGate(before, after) : null;
    if (autoGate) await this.freeze(autoGate);
    const gate =
      gateInfo ?? (autoGate ? { gate: autoGate, decision: 'auto_approved' as const } : null);

    await appendEvent(this.project.root, {
      at: this.project.now().toISOString(),
      from: label(before),
      to: label(after),
      by,
      summary,
      gate: gate?.gate ?? null,
      decision: gate?.decision ?? null,
    });
    await this.persist(`forge(${label(after)}): ${summary}`);
  }

  private async freeze(gate: GateId): Promise<void> {
    const base = `${gate}-${isoDate(this.project.now())}`;
    const taken = new Set((await listBaselines(this.project.root)).map((b) => b.name));
    let name = base;
    let n = 2;
    while (taken.has(name)) {
      name = `${base}-${String(n)}`;
      n++;
    }
    await freezeBaseline(this.project.store, this.project.git, this.project.root, {
      name,
      gate,
      now: this.project.now(),
    });
  }

  private async persist(message: string): Promise<void> {
    await writeJsonFile(
      join(this.project.root, forgePaths.state),
      toStateFile(this.actor, this.project.now()),
    );
    await this.project.git.commit([forgePaths.root], message);
  }
}

/** The gate a NEXT passed straight through because the mode allowed it, if any. */
function autoPassedGate(before: StateDescription, after: StateDescription): GateId | null {
  const gate = GATE_AFTER[before.state];
  return gate !== undefined && after.pendingGate !== gate && after.status === 'RUNNING'
    ? gate
    : null;
}

function label(s: StateDescription): string {
  return s.sprintPhase ? `${s.state}.${s.sprintPhase}` : s.state;
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}
