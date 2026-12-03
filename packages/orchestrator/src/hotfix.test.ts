import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { readEvents } from '@sprintforge/core';
import { simpleGit } from 'simple-git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { nextPatch, runHotfix } from './hotfix.js';
import { buildIntake } from './intake.js';
import { HeadlessInteraction } from './interaction.js';
import { Orchestrator } from './pipeline.js';
import { readPendingRelease } from './release.js';
import type { CommandRunner } from './sprint/dev-test.js';
import { fakeTeam } from './test/fake-team.js';

const pluginDir = fileURLToPath(new URL('../../../', import.meta.url));
const now = () => new Date('2026-12-03T10:00:00Z');
const allPass: CommandRunner = () => Promise.resolve({ code: 0, output: 'ok' });

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'forge-hotfix-'));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('release and hotfix (§13.4, §15.10)', () => {
  it('prepares v1.0.0, tags it only after a person approves G6, then ships a PATCH hotfix', async () => {
    const { intake } = buildIntake({
      root,
      idea: 'A small online store',
      mode: 'autopilot',
      aiBudgetUsd: 50,
      now: now(),
    });
    const forge = await Orchestrator.start({
      root,
      pluginDir,
      intake,
      runner: fakeTeam(),
      interaction: new HeadlessInteraction({ approveGates: true }),
      now,
      commandRunner: allPass,
    });
    expect(await forge.run()).toEqual({ status: 'awaiting_gate', gate: 'G6' });
    const git = simpleGit({ baseDir: root });
    expect((await git.tags()).all).not.toContain('v1.0.0');
    expect(await readPendingRelease(root)).toMatchObject({ kind: 'release', version: '1.0.0' });
    await expect(runHotfix(forge, 'x')).rejects.toThrow(/released project/);

    await forge.approve('user');
    expect(forge.state.state).toBe('MAINTENANCE');
    expect((await git.tags()).all).toContain('v1.0.0');

    const outcome = await runHotfix(forge, 'Checkout total ignores the discount code', {
      commandRunner: allPass,
    });
    expect(outcome).toEqual({
      status: 'awaiting_g6',
      ticket: 'BUG-001',
      branch: 'hotfix/BUG-001-checkout-total-ignores-the-discount-code',
      version: '1.0.1',
    });
    expect(forge.state).toMatchObject({ state: 'HOTFIX_RELEASE', pendingGate: 'G6' });
    expect((await git.tags()).all).not.toContain('v1.0.1');

    await forge.approve('user');
    expect(forge.state.state).toBe('MAINTENANCE');
    expect((await git.tags()).all).toEqual(expect.arrayContaining(['v1.0.0', 'v1.0.1']));
    expect(await readFile(join(root, 'src/BUG-001.ts'), 'utf8')).toContain('BUG_001');
    const bug = await forge.project.tickets.get('BUG-001');
    expect(bug.status).toBe('done');
    expect(bug.history.map((h) => h.event)).toEqual(
      expect.arrayContaining(['in_review', 'dev_tested', 'in_qa', 'done']),
    );
    expect((await readEvents(root)).map((e) => e.summary)).toEqual(
      expect.arrayContaining(['G6 approved; v1.0.0 tagged', 'G6 approved; v1.0.1 tagged']),
    );
    expect(await readPendingRelease(root)).toBeNull();
  }, 180_000);

  it('bumps the patch number', () => {
    expect(nextPatch('v1.4.9')).toBe('1.4.10');
  });
});
