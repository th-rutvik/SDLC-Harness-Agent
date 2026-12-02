import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SimpleGitPort } from '../git/git.js';
import { ArtifactStore } from './artifact-store.js';
import { freezeBaseline, listBaselines, readBaseline } from './baselines.js';

const PRD = '.forge/docs/PRD.md';
const HLD = '.forge/docs/design/HLD.md';

let root: string;
let git: SimpleGitPort;
let store: ArtifactStore;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'forge-store-'));
  git = new SimpleGitPort(root);
  await git.ensureRepo();
  store = new ArtifactStore({ root, git, now: () => new Date('2026-12-03T09:00:00Z') });
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('ArtifactStore', () => {
  it('creates 1.0.0 drafts with a changelog and commits them', async () => {
    const created = await store.create(PRD, {
      artifact: 'PRD',
      body: '# PRD\n',
      summary: 'Initial PRD',
    });
    expect(created).toEqual({ path: PRD, artifact: 'PRD', version: '1.0.0', status: 'draft' });
    const { meta, body } = await store.read(PRD);
    expect(meta.changelog).toEqual([
      { version: '1.0.0', date: '2026-12-03', summary: 'Initial PRD', cr: null },
    ]);
    expect(body).toBe('# PRD\n');
    expect((await git.log(PRD))[0]?.message).toBe('forge(artifact): PRD 1.0.0 — Initial PRD');
  });

  it('refuses to create an artifact twice', async () => {
    await store.create(PRD, { artifact: 'PRD', body: 'a', summary: 's' });
    await expect(store.create(PRD, { artifact: 'PRD', body: 'b', summary: 's' })).rejects.toThrow(
      /already exists/,
    );
  });

  it('bumps drafts freely: minor, then patch, then major', async () => {
    await store.create(PRD, { artifact: 'PRD', body: 'v1', summary: 'Initial' });
    expect(
      (await store.update(PRD, { body: 'v2', kind: 'minor', summary: 'Add FR-015' })).version,
    ).toBe('1.1.0');
    expect(
      (await store.update(PRD, { body: 'v3', kind: 'patch', summary: 'Clarify' })).version,
    ).toBe('1.1.1');
    expect((await store.update(PRD, { body: 'v4', kind: 'major', summary: 'Scope' })).version).toBe(
      '2.0.0',
    );
    const { meta } = await store.read(PRD);
    expect(meta.changelog.map((c) => c.version)).toEqual(['1.0.0', '1.1.0', '1.1.1', '2.0.0']);
  });

  it('requires a change request to change an approved artifact', async () => {
    await store.create(PRD, { artifact: 'PRD', body: 'v1', summary: 'Initial' });
    await store.approve(PRD);
    await expect(store.update(PRD, { body: 'v2', kind: 'minor', summary: 'x' })).rejects.toThrow(
      /change request/,
    );

    const next = await store.update(PRD, {
      body: 'v2',
      kind: 'minor',
      summary: 'Guest checkout',
      cr: 'CR-001',
    });
    expect(next).toMatchObject({ version: '1.1.0', status: 'draft' });
    expect((await store.read(PRD)).meta.changelog.at(-1)).toMatchObject({ cr: 'CR-001' });
    expect((await git.log(PRD))[0]?.message).toContain('(CR-001)');
  });

  it('reads any earlier version back from git', async () => {
    await store.create(PRD, { artifact: 'PRD', body: 'first body', summary: 'Initial' });
    await store.update(PRD, { body: 'second body', kind: 'minor', summary: 'More' });
    expect(await store.readVersion(PRD, '1.0.0')).toContain('first body');
    expect(await store.readVersion(PRD, '1.1.0')).toContain('second body');
    await expect(store.readVersion(PRD, '9.9.9')).rejects.toThrow(/no committed version/);
  });

  it('lists only versioned artifacts, sorted by path', async () => {
    await store.create(PRD, { artifact: 'PRD', body: 'x', summary: 's' });
    await store.create(HLD, { artifact: 'HLD', body: 'x', summary: 's' });
    expect((await store.list()).map((a) => a.path)).toEqual([HLD, PRD]);
  });
});

describe('baselines', () => {
  it('freezes current versions, approves drafts and commits', async () => {
    await store.create(PRD, { artifact: 'PRD', body: 'x', summary: 's' });
    await store.create(HLD, { artifact: 'HLD', body: 'x', summary: 's' });
    await store.update(PRD, { body: 'y', kind: 'minor', summary: 'more' });

    const baseline = await freezeBaseline(store, git, root, {
      name: 'G3-2026-12-03',
      gate: 'G3',
      now: new Date('2026-12-03T10:00:00Z'),
    });
    expect(baseline.artifacts).toEqual({ [HLD]: '1.0.0', [PRD]: '1.1.0' });
    expect(baseline.commit).toMatch(/^[0-9a-f]{40}$/);
    expect((await store.list()).every((a) => a.status === 'approved')).toBe(true);
    expect(
      JSON.parse(await readFile(join(root, '.forge/baselines/G3-2026-12-03.json'), 'utf8')),
    ).toEqual(baseline);
    expect(await readBaseline(root, 'G3-2026-12-03')).toEqual(baseline);
    expect((await git.log('.forge/baselines/G3-2026-12-03.json'))[0]?.message).toBe(
      'forge(baseline): G3-2026-12-03 = HLD 1.0.0, PRD 1.1.0',
    );
  });

  it('never overwrites a baseline and rejects unsafe names', async () => {
    await store.create(PRD, { artifact: 'PRD', body: 'x', summary: 's' });
    await freezeBaseline(store, git, root, { name: 'sprint-1', gate: 'G5' });
    await expect(
      freezeBaseline(store, git, root, { name: 'sprint-1', gate: 'G5' }),
    ).rejects.toThrow(/exists/);
    await expect(freezeBaseline(store, git, root, { name: '../evil', gate: null })).rejects.toThrow(
      /Invalid/,
    );
  });

  it('lists baselines oldest first', async () => {
    await store.create(PRD, { artifact: 'PRD', body: 'x', summary: 's' });
    await freezeBaseline(store, git, root, {
      name: 'G1',
      gate: 'G1',
      now: new Date('2026-12-01T00:00:00Z'),
    });
    await freezeBaseline(store, git, root, {
      name: 'G3',
      gate: 'G3',
      now: new Date('2026-12-05T00:00:00Z'),
    });
    expect((await listBaselines(root)).map((b) => b.name)).toEqual(['G1', 'G3']);
  });
});
