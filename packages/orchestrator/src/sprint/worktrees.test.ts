import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { simpleGit } from 'simple-git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { branchSlug, WorktreeManager } from './worktrees.js';

let root: string;
let manager: WorktreeManager;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'forge-wt-'));
  const git = simpleGit({ baseDir: root });
  await git.init(['-b', 'main']);
  await git.addConfig('user.name', 'test');
  await git.addConfig('user.email', 'test@example.invalid');
  await writeFile(join(root, 'README.md'), '# app\n');
  await git.add('.').then(() => git.commit('init'));
  manager = new WorktreeManager(root);
  await manager.ignoreWorktrees();
  await git.add('.gitignore').then(() => git.commit('ignore worktrees'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('WorktreeManager', () => {
  it('makes readable branch slugs', () => {
    expect(branchSlug('Create POST /orders endpoint!')).toBe('create-post-orders-endpoint');
    expect(branchSlug('  --Ünïcode & spaces--  ')).toBe('n-code-spaces');
  });

  it('creates one worktree per ticket, reuses it, and lists them', async () => {
    const be = await manager.create('BE-012', 'Create POST /orders endpoint');
    const fe = await manager.create('FE-021', 'Checkout page');
    expect(be).toEqual({
      ticket: 'BE-012',
      branch: 'feat/BE-012-create-post-orders-endpoint',
      path: '.forge/worktrees/BE-012',
    });
    expect(await manager.create('BE-012', 'Create POST /orders endpoint')).toEqual(be);
    expect((await manager.list()).map((w) => w.ticket).sort((a, b) => a.localeCompare(b))).toEqual([
      'BE-012',
      'FE-021',
    ]);
    expect(fe.branch).toBe('feat/FE-021-checkout-page');
    expect(await readFile(join(root, '.gitignore'), 'utf8')).toBe('.forge/worktrees/\n');
  });

  it('isolates work, shows only the branch diff, and squash-merges it', async () => {
    const wt = await manager.create('BE-012', 'Orders');
    const wtGit = simpleGit({ baseDir: join(root, wt.path) });
    await writeFile(join(root, wt.path, 'orders.ts'), 'export const orders = [];\n');
    await wtGit.add('orders.ts').then(() => wtGit.commit('feat(orders): add orders [BE-012]'));

    const diff = await manager.diff(wt.branch);
    expect(diff).toContain('+export const orders = [];');
    expect(diff).not.toContain('README');

    const sha = await manager.squashMerge(wt.branch, 'feat(orders): orders (#BE-012)');
    expect(sha).toMatch(/^[0-9a-f]+$/);
    expect(await readFile(join(root, 'orders.ts'), 'utf8')).toBe('export const orders = [];\n');
    const log = await simpleGit({ baseDir: root }).log();
    expect(log.latest?.message).toBe('feat(orders): orders (#BE-012)');

    await manager.remove('BE-012');
    expect(await manager.list()).toEqual([]);
  });

  it('aborts cleanly on a merge conflict', async () => {
    const a = await manager.create('BE-001', 'A');
    const b = await manager.create('BE-002', 'B');
    for (const [wt, text] of [
      [a, 'from A\n'],
      [b, 'from B\n'],
    ] as const) {
      const g = simpleGit({ baseDir: join(root, wt.path) });
      await writeFile(join(root, wt.path, 'README.md'), text);
      await g.add('README.md').then(() => g.commit(`change ${wt.ticket}`));
    }
    await manager.squashMerge(a.branch, 'merge A');
    await expect(manager.squashMerge(b.branch, 'merge B')).rejects.toThrow(/merge conflict/);
    const status = await simpleGit({ baseDir: root }).status();
    expect(status.conflicted).toEqual([]);
    expect(await readFile(join(root, 'README.md'), 'utf8')).toBe('from A\n');
  });
});
