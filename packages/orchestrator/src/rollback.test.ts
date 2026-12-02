import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ChangeStore } from '@sprintforge/core';
import { simpleGit } from 'simple-git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { rollback } from './rollback.js';

let root: string;
const now = new Date('2026-12-03T10:00:00Z');

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'forge-rollback-'));
  const git = simpleGit({ baseDir: root });
  await git.init(['-b', 'main']);
  await git.addConfig('user.name', 'test');
  await git.addConfig('user.email', 'test@example.invalid');
  await writeFile(join(root, 'app.ts'), 'v1\n');
  await git.add('.').then(() => git.commit('sprint 1 work'));
  await git.addAnnotatedTag('sprint-1-end', 'Sprint 1');
  await writeFile(join(root, 'app.ts'), 'v2 (broken)\n');
  await git.add('.').then(() => git.commit('sprint 2 work'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('rollback (§13.3)', () => {
  it('restores a sprint tag on a new branch, records a CR, and leaves main untouched', async () => {
    const git = simpleGit({ baseDir: root });
    const mainBefore = (await git.revparse(['main'])).trim();

    const result = await rollback(root, 'sprint-1-end', 'Sprint 2 broke checkout', now);

    expect(result).toMatchObject({ branch: 'rollback/sprint-1-end-2026-12-03', cr: 'CR-001' });
    expect((await git.revparse(['--abbrev-ref', 'HEAD'])).trim()).toBe('main');
    expect(await readFile(join(root, 'app.ts'), 'utf8')).toBe('v2 (broken)\n');
    expect(await git.show(['rollback/sprint-1-end-2026-12-03:app.ts'])).toBe('v1\n');

    // main only gained the CR record; nothing was rewritten.
    const log = await git.log({ from: mainBefore, to: 'main' });
    expect(log.all.map((c) => c.message)).toEqual([
      'forge(CHANGE_REQUEST): CR-001 rollback to sprint-1-end',
    ]);
    const cr = await new ChangeStore(root).read('CR-001');
    expect(cr.body).toContain('Reason: Sprint 2 broke checkout');
  });

  it('refuses unknown targets, missing reasons and uncommitted work', async () => {
    await expect(rollback(root, 'sprint-9-end', 'x', now)).rejects.toThrow(
      /No sprint tag or baseline/,
    );
    await expect(rollback(root, 'sprint-1-end', ' ', now)).rejects.toThrow(/needs a reason/);
    await writeFile(join(root, 'app.ts'), 'dirty\n');
    await expect(rollback(root, 'sprint-1-end', 'x', now)).rejects.toThrow(/Commit or stash/);
  });
});
