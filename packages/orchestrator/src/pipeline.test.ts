import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  listBaselines,
  readEvents,
  readUsage,
  SimpleGitPort,
  type GateId,
} from '@sprintforge/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildIntake } from './intake.js';
import { HeadlessInteraction, type GateDecision, type Interaction } from './interaction.js';
import { Orchestrator } from './pipeline.js';
import { blockedResult, fakeTeam } from './test/fake-team.js';

const pluginDir = fileURLToPath(new URL('../../../', import.meta.url));
const exampleDoc = join(pluginDir, 'examples', 'online-store-prd.pdf');
const now = () => new Date('2026-12-03T10:00:00Z');

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'forge-run-'));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const exists = async (path: string) =>
  access(join(root, path)).then(
    () => true,
    () => false,
  );

class ScriptedGates implements Interaction {
  readonly seen: GateId[] = [];
  readonly messages: string[] = [];
  private readonly decide: (gate: GateId) => GateDecision;
  constructor(decide: (gate: GateId) => GateDecision) {
    this.decide = decide;
  }
  ask = () => Promise.resolve({});
  decideGate(gate: GateId): Promise<GateDecision> {
    this.seen.push(gate);
    return Promise.resolve(this.decide(gate));
  }
  info(message: string): void {
    this.messages.push(message);
  }
}

async function start(
  mode: 'supervised' | 'checkpoint' | 'autopilot',
  interaction: Interaction,
  runner = fakeTeam(),
  opts: { idea?: string; budget?: number } = {},
) {
  const { intake } = buildIntake({
    root,
    ...(opts.idea ? { idea: opts.idea } : { docs: [exampleDoc] }),
    mode,
    aiBudgetUsd: opts.budget ?? 50,
    now: now(),
  });
  return Orchestrator.start({
    root,
    pluginDir,
    runner,
    interaction,
    intake,
    now,
    stopAtSprints: true,
  });
}

describe('Phase 5 done-when: start --doc <pdf> --mode checkpoint reaches G4 with green gates', () => {
  it('runs intake → PRD → stack → tools → architecture → backlog, approving G1/G3 and auto-passing G2/G4', async () => {
    const gates = new ScriptedGates(() => 'approve');
    const runner = fakeTeam();
    const forge = await start('checkpoint', gates, runner);

    const outcome = await forge.run();

    expect(outcome).toEqual({ status: 'reached_sprint', sprint: 0 });
    expect(gates.seen).toEqual(['G1', 'G3']); // checkpoint pauses only at G1 and G3 before sprints
    expect((await listBaselines(root)).map((b) => b.gate)).toEqual(['G1', 'G2', 'G3', 'G4']);

    const events = await readEvents(root);
    expect(events.filter((e) => e.decision === 'auto_approved').map((e) => e.gate)).toEqual([
      'G2',
      'G4',
    ]);
    expect(events.filter((e) => e.decision === 'approved').map((e) => e.gate)).toEqual([
      'G1',
      'G3',
    ]);

    expect(runner.calls.map((c) => c.agent)).toEqual([
      'document-analyst',
      'product-manager',
      'solution-architect',
      'database-designer',
      'ui-ux-designer',
      'solution-architect',
      'scrum-master',
      'scrum-master',
    ]);
    expect(await exists('.forge/docs/source/online-store-prd.pdf.md')).toBe(true);
    expect(await exists('.claude/skills/react-vite-patterns/SKILL.md')).toBe(true);
    expect(JSON.parse(await readFile(join(root, '.forge/toolchain.json'), 'utf8'))).toMatchObject({
      packs: ['react-vite', 'express'],
    });
    expect(JSON.parse(await readFile(join(root, '.forge/state.json'), 'utf8'))).toMatchObject({
      state: 'SPRINT',
      sprintPhase: 'PLANNING',
    });
    expect(await readUsage(root)).toHaveLength(8);
    expect((await new SimpleGitPort(root).log('.forge/state.json')).length).toBeGreaterThan(8);
  }, 60_000);

  it('passes the prompt contract: inputs, outputs, template and the result instruction', async () => {
    const runner = fakeTeam();
    await (
      await start('autopilot', new HeadlessInteraction({ approveGates: false }), runner)
    ).run();
    const prompt = runner.calls.find((c) => c.agent === 'product-manager')?.prompt ?? '';
    expect(prompt).toContain('**Task (mode: prd):**');
    expect(prompt).toContain('.forge/docs/REQUIREMENTS_EXTRACT.json');
    expect(prompt).toContain('PRD.template.md');
    expect(prompt).toContain('forge:agent-result-contract');
  }, 60_000);
});

describe('modes, pauses and resume', () => {
  it('supervised headless run pauses at G1, and resume continues to the next gate', async () => {
    const forge = await start('supervised', new HeadlessInteraction({ approveGates: false }));
    expect(await forge.run()).toEqual({ status: 'awaiting_gate', gate: 'G1' });

    const resumed = await Orchestrator.resume({
      root,
      pluginDir,
      runner: fakeTeam(),
      interaction: new ScriptedGates(() => 'approve'),
      now,
      stopAtSprints: true,
    });
    await resumed.approve();
    const outcome = await resumed.run();
    expect(outcome).toEqual({ status: 'reached_sprint', sprint: 0 });
  }, 60_000);

  it('autopilot runs to the first sprint with no gate questions', async () => {
    const gates = new ScriptedGates(() => 'pause');
    expect(await (await start('autopilot', gates)).run()).toEqual({
      status: 'reached_sprint',
      sprint: 0,
    });
    expect(gates.seen).toEqual([]);
  }, 60_000);

  it('"request changes" at a gate opens a change request', async () => {
    const forge = await start('supervised', new ScriptedGates(() => 'request_changes'));
    expect(await forge.run()).toEqual({ status: 'change_requested', gate: 'G1' });
    expect(forge.state.status).toBe('CHANGE_REQUEST');
  }, 60_000);

  it('refuses to start twice in the same project', async () => {
    await start('autopilot', new HeadlessInteraction({ approveGates: false }));
    await expect(
      start('autopilot', new HeadlessInteraction({ approveGates: false })),
    ).rejects.toThrow(/resume/);
  }, 60_000);
});

describe('questions, escalation and budget', () => {
  it('idea path: unanswered discovery questions become logged assumptions', async () => {
    const runner = fakeTeam({
      'product-manager': (_req, call) =>
        call === 1 ? { result: blockedResult('product-manager') } : { files: {}, text: '' },
    });
    const forge = await start(
      'autopilot',
      new HeadlessInteraction({ approveGates: false }),
      runner,
      { idea: 'A shared to-do app' },
    );
    const outcome = await forge.run();
    // The second PM call returned no result block → retried twice → escalated.
    expect(outcome.status).toBe('blocked');
    expect(await readFile(join(root, '.forge/ASSUMPTIONS.md'), 'utf8')).toMatch(
      /product-manager Q1: Who are the users\?/,
    );
    const retryPrompt = runner.calls.filter((c) => c.agent === 'product-manager')[1]?.prompt ?? '';
    expect(retryPrompt).toContain('Answers to your earlier questions');
  }, 60_000);

  it('escalates to BLOCKED after the agent fails the contract 3 times', async () => {
    const runner = fakeTeam({ 'document-analyst': () => ({ text: 'I could not finish.' }) });
    const forge = await start(
      'autopilot',
      new HeadlessInteraction({ approveGates: false }),
      runner,
    );
    const outcome = await forge.run();
    expect(outcome.status).toBe('blocked');
    expect(runner.calls.filter((c) => c.agent === 'document-analyst')).toHaveLength(3);
    expect(forge.state.status).toBe('BLOCKED');
  }, 60_000);

  it('pauses when the AI budget runs out', async () => {
    const pricey = fakeTeam();
    const forge = await start(
      'autopilot',
      new HeadlessInteraction({ approveGates: false }),
      pricey,
      { budget: 0.03 },
    );
    const outcome = await forge.run();
    expect(outcome.status).toBe('budget_paused');
    expect(forge.spentUsd).toBeGreaterThanOrEqual(0.03);
  }, 60_000);
});
