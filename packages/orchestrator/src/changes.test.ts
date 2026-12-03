import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ChangeStore, readEvents } from '@sprintforge/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { autopilotDecision, runChangeRequest } from './changes.js';
import { buildIntake } from './intake.js';
import { HeadlessInteraction } from './interaction.js';
import { Orchestrator } from './pipeline.js';
import type { CommandRunner } from './sprint/dev-test.js';
import { fakeTeam } from './test/fake-team.js';

const pluginDir = fileURLToPath(new URL('../../../', import.meta.url));
const now = () => new Date('2026-12-03T10:00:00Z');
const allPass: CommandRunner = () => Promise.resolve({ code: 0, output: '' });

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'forge-change-'));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

async function forgeAt(mode: 'autopilot' | 'supervised', stopAtSprints: boolean) {
  const { intake } = buildIntake({
    root,
    idea: 'An online store',
    mode,
    aiBudgetUsd: 50,
    now: now(),
  });
  return Orchestrator.start({
    root,
    pluginDir,
    runner: fakeTeam(),
    interaction: new HeadlessInteraction({ approveGates: true }),
    intake,
    now,
    stopAtSprints,
    commandRunner: allPass,
  });
}

describe('Phase 7 done-when: a mid-project CR is analyzed, approved, re-planned and delivered next sprint', () => {
  it('"add a role-based admin area": PRD bumped via CR-001, tickets marked stale, CH-001 delivered with traceability', async () => {
    const forge = await forgeAt('autopilot', true);
    expect(await forge.run()).toEqual({ status: 'reached_sprint', sprint: 0 });

    const outcome = await runChangeRequest(forge, 'Add a role-based admin area');
    expect(outcome).toEqual({
      cr: 'CR-001',
      status: 'approved',
      classification: 'MINOR',
      staleTickets: ['BE-001', 'DB-001', 'FE-001'],
    });

    const prd = await forge.project.store.read('.forge/docs/PRD.md');
    expect(prd.meta.version).toBe('1.1.0');
    expect(prd.meta.changelog.at(-1)?.cr).toBe('CR-001');
    expect((await new ChangeStore(root).read('CR-001')).meta).toMatchObject({
      status: 'approved',
      targetSprint: 0,
    });
    expect(forge.state).toMatchObject({
      state: 'SPRINT',
      sprintPhase: 'PLANNING',
      status: 'RUNNING',
    });
    expect(await readFile(join(root, '.forge/sprints/ROADMAP.md'), 'utf8')).toContain('re-planned');

    // Deliver: run the rest of the project in autopilot.
    const resumed = await Orchestrator.resume({
      root,
      pluginDir,
      runner: fakeTeam(),
      interaction: new HeadlessInteraction({ approveGates: false }),
      now,
      commandRunner: allPass,
    });
    expect(await resumed.run()).toEqual({ status: 'awaiting_gate', gate: 'G6' });
    const ch = await resumed.project.tickets.get('CH-001');
    expect(ch).toMatchObject({
      status: 'done',
      changeRequest: 'CR-001',
      sprint: 1,
      linkedRequirements: ['FR-002'],
    });
    expect(ch.history.map((h) => h.event)).toEqual(
      expect.arrayContaining(['ready', 'in_review', 'done']),
    );
    await readFile(join(root, 'src/CH-001.ts'), 'utf8');
    expect((await new ChangeStore(root).read('CR-001')).meta.status).toBe('done');

    const events = await readEvents(root);
    expect(events.map((e) => e.summary)).toEqual(
      expect.arrayContaining(['change requested', 'CR-001 approved (MINOR)']),
    );
  }, 180_000);
});

describe('change decisions (§13.2)', () => {
  it('autopilot never approves MAJOR changes on its own', () => {
    expect(autopilotDecision('MAJOR')).toBe('pause');
    expect(autopilotDecision('MINOR')).toBe('approve_now');
    expect(autopilotDecision('PATCH')).toBe('approve_now');
  });

  it('supervised leaves the CR proposed and the run in CHANGE_REQUEST until a person decides', async () => {
    const forge = await forgeAt('supervised', true);
    await forge.run();
    const outcome = await runChangeRequest(forge, 'Add a role-based admin area');
    expect(outcome.status).toBe('proposed');
    expect(forge.state.status).toBe('CHANGE_REQUEST');
  }, 120_000);

  it('a rejected CR stays on file and the run returns to where it was', async () => {
    const forge = await forgeAt('supervised', true);
    await forge.run();
    const outcome = await runChangeRequest(forge, 'Rewrite it in Rust', { decision: 'reject' });
    expect(outcome.status).toBe('rejected');
    expect((await new ChangeStore(root).read('CR-001')).meta.status).toBe('rejected');
    expect(forge.state.status).not.toBe('CHANGE_REQUEST');
  }, 120_000);
});
