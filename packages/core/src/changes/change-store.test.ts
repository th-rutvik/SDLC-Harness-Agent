import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ChangeStore } from './change-store.js';

let root: string;
let store: ChangeStore;
const now = new Date('2026-12-03T10:00:00Z');

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'forge-cr-'));
  store = new ChangeStore(root);
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('ChangeStore', () => {
  it('numbers change requests and records the request', async () => {
    const first = await store.create({
      title: 'Add admin area',
      request: 'Role-based admin area.',
      requestedBy: 'user',
      now,
    });
    const second = await store.create({
      title: 'Guest checkout',
      request: 'Allow guests.',
      requestedBy: 'gate G1',
      now,
    });
    expect([first.id, second.id]).toEqual(['CR-001', 'CR-002']);
    expect(first).toMatchObject({
      status: 'proposed',
      requestedAt: '2026-12-03',
      targetSprint: null,
    });
    const text = await readFile(join(root, '.forge/changes/CR-001.md'), 'utf8');
    expect(text).toContain('# CR-001: Add admin area');
    expect(text).toContain('Role-based admin area.');
  });

  it('follows the §13.2 decision flow', async () => {
    const cr = await store.create({ title: 'x', request: 'y', requestedBy: 'user', now });
    await store.update(cr.id, { status: 'approved', classification: 'MAJOR', targetSprint: 2 });
    await expect(store.update(cr.id, { status: 'rejected' })).rejects.toThrow(
      /cannot go from approved to rejected/,
    );
    const done = await store.update(cr.id, { status: 'done' });
    expect(done).toMatchObject({ status: 'done', classification: 'MAJOR', targetSprint: 2 });
    expect((await store.list()).map((c) => c.status)).toEqual(['done']);
  });

  it('keeps rejected CRs on file and never reopens them', async () => {
    const cr = await store.create({ title: 'x', request: 'y', requestedBy: 'user', now });
    await store.update(cr.id, { status: 'rejected' });
    await expect(store.update(cr.id, { status: 'approved' })).rejects.toThrow(/cannot go/);
    expect((await store.read(cr.id)).meta.status).toBe('rejected');
  });

  it('rejects path-like ids', async () => {
    await expect(store.read('../x')).rejects.toThrow(/Invalid change request id/);
  });
});
