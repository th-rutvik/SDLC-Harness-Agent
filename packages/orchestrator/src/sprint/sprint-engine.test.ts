import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { listBaselines, readEvents } from '@sprintforge/core';
import { simpleGit } from 'simple-git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildIntake } from '../intake.js';
import { HeadlessInteraction } from '../interaction.js';
import { Orchestrator } from '../pipeline.js';
import { fakeTeam } from '../test/fake-team.js';
import type { CommandRunner } from './dev-test.js';

const pluginDir = fileURLToPath(new URL('../../../../', import.meta.url));
const now = () => new Date('2026-12-03T10:00:00Z');
const allPass: CommandRunner = () => Promise.resolve({ code: 0, output: 'ok' });

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'forge-sprint-'));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

async function autopilot(runner = fakeTeam(), commandRunner: CommandRunner = allPass) {
  const { intake } = buildIntake({
    root,
    idea: 'An online store',
    mode: 'autopilot',
    aiBudgetUsd: 50,
    now: now(),
  });
  return Orchestrator.start({
    root,
    pluginDir,
    runner,
    interaction: new HeadlessInteraction({ approveGates: false }),
    intake,
    now,
    commandRunner,
  });
}

describe('Phase 6: the sprint engine runs 2 sprints end to end', () => {
  it('plans, builds in worktrees, reviews, merges, QAs, demos, retros, tags — then stops at G6', async () => {
    const runner = fakeTeam();
    const forge = await autopilot(runner);
    const outcome = await forge.run();

    expect(outcome).toEqual({ status: 'awaiting_gate', gate: 'G6' });

    // Every ticket's code was merged into the main branch.
    for (const file of ['src/DB-001.ts', 'src/BE-001.ts', 'src/FE-001.ts'])
      await access(join(root, file));
    const tickets = await forge.project.tickets.list();
    expect(tickets.map((t) => [t.id, t.status])).toEqual([
      ['BE-001', 'done'],
      ['DB-001', 'done'],
      ['FE-001', 'done'],
    ]);

    // Sprint tags and baselines, and green quality gates for both sprints.
    const tags = (await simpleGit({ baseDir: root }).tags()).all;
    expect(tags).toEqual(expect.arrayContaining(['sprint-0-end', 'sprint-1-end']));
    expect((await listBaselines(root)).map((b) => b.name)).toEqual(
      expect.arrayContaining(['sprint-0', 'sprint-1']),
    );
    const gates = await readFile(join(root, '.forge/sprints/sprint-0/quality-gates.md'), 'utf8');
    expect(gates).not.toContain('❌');
    const events = await readEvents(root);
    expect(events.some((e) => e.summary === 'sprint 0 green')).toBe(true);
    expect(events.some((e) => e.summary === 'sprint 1 green')).toBe(true);

    // DB-001 was built before BE-001 (dependency), each with its own worktree branch.
    const builds = runner.calls
      .filter((c) => c.agent === 'backend-developer')
      .map((c) => /Implement (\S+):/.exec(c.prompt)?.[1]);
    expect(builds).toEqual(['DB-001', 'BE-001']);
    // Project memory and demo media.
    await access(join(root, '.forge/REUSE_REGISTRY.md'));
    await access(join(root, '.forge/sprints/sprint-0/demo/checkout.webm'));
    const demoPrompt =
      runner.calls.find((c) => c.prompt.includes('(mode: demo-acceptance)'))?.prompt ?? '';
    expect(demoPrompt).toContain('demo/checkout.webm');
    expect(runner.calls.filter((c) => c.agent === 'tech-writer')).toHaveLength(2);
    const reviewPrompt = runner.calls.find((c) => c.agent === 'code-reviewer')?.prompt ?? '';
    expect(reviewPrompt).toMatch(/reviews\/DB-001\.diff/);
  }, 120_000);

  it('supervised G5 shows the sprint quality gates and the demo in the gate summary', async () => {
    const summaries: Record<string, string> = {};
    const interaction = {
      ask: () => Promise.resolve({}),
      decideGate: (gate: string, summary: string) => {
        summaries[gate] = summary;
        return Promise.resolve(gate === 'G5' ? ('pause' as const) : ('approve' as const));
      },
      info: () => undefined,
    };
    const { intake } = buildIntake({
      root,
      idea: 'An online store',
      mode: 'supervised',
      aiBudgetUsd: 50,
      now: now(),
    });
    const forge = await Orchestrator.start({
      root,
      pluginDir,
      runner: fakeTeam(),
      interaction,
      intake,
      now,
      commandRunner: allPass,
    });
    expect(await forge.run()).toEqual({ status: 'awaiting_gate', gate: 'G5' });
    expect(summaries.G5).toContain('Sprint 0 — demo: .forge/sprints/sprint-0/demo.md');
    expect(summaries.G5).toContain('| Secrets | 0 | ≤ 0 | ✅ pass |');
  }, 120_000);

  it('sends changes requested back to BUILD and blocks after the review-loop limit', async () => {
    const runner = fakeTeam({
      'code-reviewer': () => ({
        result: {
          agent: 'code-reviewer',
          status: 'done',
          summary: 'Missing authorization.',
          artifacts: [],
          questions: [],
          assumptions: [],
          data: {
            verdict: 'changes_requested',
            findings: [
              {
                severity: 'major',
                file: 'src/x.ts',
                line: 1,
                rule: 'authz',
                issue: 'no check',
                fix: 'add check',
              },
            ],
            checks: {},
          },
        },
      }),
    });
    const forge = await autopilot(runner);
    const outcome = await forge.run();
    expect(outcome.status).toBe('blocked');
    expect(outcome.status === 'blocked' ? outcome.reason : '').toMatch(/review loop limit/);
    expect(runner.calls.filter((c) => c.agent === 'code-reviewer').length).toBeGreaterThanOrEqual(
      3,
    );
  }, 120_000);

  it('blocks when dev-test still fails after the author tried to fix it twice', async () => {
    const failing: CommandRunner = (_c, args) =>
      Promise.resolve(
        args[2] === 'test' ? { code: 1, output: 'FAIL orders.test.ts' } : { code: 0, output: '' },
      );
    const runner = fakeTeam();
    const outcome = await (await autopilot(runner, failing)).run();
    expect(outcome.status).toBe('blocked');
    const fixPrompts = runner.calls.filter((c) => c.prompt.includes('Dev-test failed'));
    expect(fixPrompts).toHaveLength(2);
    expect(fixPrompts[0]?.prompt).toContain('FAIL orders.test.ts');
  }, 120_000);
});
