import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { GateId } from '@sprintforge/core';
import type { CommandRunner } from '@sprintforge/orchestrator';
import { fakeTeam } from '@sprintforge/orchestrator/testing';
import type { FastifyInstance } from 'fastify';
import { simpleGit } from 'simple-git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildServer } from './app.js';
import { RunControl } from './run-control.js';

const pluginDir = fileURLToPath(new URL('../../../', import.meta.url));
const now = () => new Date('2026-12-03T10:00:00Z');
const allPass: CommandRunner = () => Promise.resolve({ code: 0, output: 'ok' });

let root: string;
let control: RunControl;
let app: FastifyInstance;

async function serve(token?: string) {
  control = new RunControl({
    root,
    pluginDir,
    makeRunner: () => fakeTeam(),
    now,
    commandRunner: allPass,
  });
  await control.load();
  app = await buildServer({ control, ...(token ? { token } : {}), stream: { pollMs: 20 } });
}

const get = async <T = unknown>(url: string): Promise<T> => {
  const res = await app.inject({ method: 'GET', url });
  expect(res.statusCode, `${url}: ${res.body}`).toBe(200);
  return res.json<T>();
};

const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload });

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'forge-server-'));
  await serve();
});

afterEach(async () => {
  await control.idle();
  await app.close();
  await rm(root, { recursive: true, force: true });
});

/** Approves whatever gate is waiting until the project is released. */
async function approveEveryGate(): Promise<GateId[]> {
  const approved: GateId[] = [];
  for (let i = 0; i < 20; i++) {
    await control.idle();
    const status = await get<{
      state: { state: string; pendingGate: GateId | null };
      lastError: string | null;
    }>('/api/status');
    expect(status.lastError).toBeNull();
    if (status.state.state === 'MAINTENANCE') break;
    const pending = (await get<{ gate: GateId; summary: string }[]>('/api/approvals'))[0];
    if (!pending) throw new Error(`nothing to approve in ${status.state.state}`);
    expect(pending.gate).toBe(status.state.pendingGate);
    expect(pending.summary).toContain(`Gate ${pending.gate}`);
    const res = await post(`/api/approvals/${pending.gate}`, { decision: 'approve', by: 'dana' });
    expect(res.statusCode).toBe(202);
    approved.push(pending.gate);
  }
  return approved;
}

/** The read views the dashboard uses, after a whole project. */
async function checkReadViews(): Promise<void> {
  const artifacts = await get<{ path: string; version: string }[]>('/api/artifacts');
  const prd = artifacts.find((a) => a.path === '.forge/docs/PRD.md');
  expect(prd?.version).toMatch(/^1\./);
  const version = await get<{ text: string }>(
    `/api/artifact/version?path=.forge/docs/PRD.md&version=1.0.0`,
  );
  expect(version.text).toContain('version: 1.0.0');
  expect((await get<unknown[]>('/api/tickets')).length).toBeGreaterThan(0);
  const sprints = await get<{ sprint: number; files: string[] }[]>('/api/sprints');
  expect(sprints[0]?.files.length).toBeGreaterThan(0);
  const trace = await get<{
    trace: { requirements: { id: string; tests: unknown[]; demoSprint: number | null }[] };
    gaps: { noTest: string[] };
  }>('/api/traceability');
  expect(trace.trace.requirements[0]).toMatchObject({
    id: 'FR-001',
    tests: [{ id: 'E2E-001', result: 'pass' }],
  });
  expect(trace.trace.requirements[0]?.demoSprint).not.toBeNull();
  expect(trace.gaps.noTest).toEqual([]);
  expect(await get('/api/usage')).toHaveProperty('summary');
  const events = await get<{ summary: string; by: string }[]>('/api/events');
  expect(events.some((e) => e.summary === 'G1 approved' && e.by === 'dana')).toBe(true);
  expect(await get('/api/baselines')).not.toEqual([]);
  const settings = await get<{ stackPacks: string[] }>('/api/settings');
  expect(settings.stackPacks).toContain('express');
  const spec = await get<{ paths: Record<string, unknown> }>('/api/openapi.json');
  expect(Object.keys(spec.paths)).toContain('/api/approvals/{gate}');
}

describe('Phase 8 done-when: run a whole project and approve every gate through the API', () => {
  it('starts from the wizard, stops at each gate, and releases v1.0.0 after G6', async () => {
    expect(await get('/api/status')).toMatchObject({ project: false, running: false });

    const start = await post('/api/run/start', {
      idea: 'An online store',
      mode: 'supervised',
      aiBudgetUsd: 50,
    });
    expect(start.statusCode).toBe(202);
    await expect(post('/api/run/start', { idea: 'again' }).then((r) => r.statusCode)).resolves.toBe(
      409,
    );

    const approved = await approveEveryGate();

    expect(approved.slice(0, 4)).toEqual(['G1', 'G2', 'G3', 'G4']);
    expect(approved.filter((g) => g === 'G5').length).toBeGreaterThanOrEqual(1);
    expect(approved.at(-1)).toBe('G6');
    expect((await simpleGit({ baseDir: root }).tags()).all).toContain('v1.0.0');

    await checkReadViews();
  }, 240_000);

  it('"Request changes" at a gate becomes a change request, then the gate waits again', async () => {
    await post('/api/run/start', { idea: 'An online store', mode: 'autopilot', aiBudgetUsd: 50 });
    await control.idle();
    // Autopilot passes G1–G4; G5 waits only if the sprint is not green, so drive to G6.
    let status = await get<{ state: { pendingGate: GateId | null } }>('/api/status');
    expect(status.state.pendingGate).toBe('G6');

    const wrong = await post('/api/approvals/G1', { decision: 'approve' });
    expect(wrong.statusCode).toBe(409);
    const bad = await post('/api/approvals/G6', { decision: 'request_changes' });
    expect(bad.statusCode).toBe(400);

    const res = await post('/api/approvals/G6', {
      decision: 'request_changes',
      feedback: 'Add a role-based admin area',
      by: 'dana',
    });
    expect(res.statusCode).toBe(202);
    await control.idle();
    const changes = await get<{ id: string; status: string }[]>('/api/changes');
    expect(changes[0]).toMatchObject({ id: 'CR-001' });
    status = await get('/api/status');
    expect(status.state.pendingGate).toBe('G6');
    // The G6 summary warns that the approved change is not delivered yet.
    const [g6] = await get<{ summary: string }[]>('/api/approvals');
    expect(g6?.summary).toMatch(
      /Not in this release yet:\n {2}CR-001 Add a role-based admin area: CH-001 \(todo\)/,
    );
  }, 240_000);
});

describe('API safety', () => {
  it('refuses paths outside .forge/ and docs/', async () => {
    for (const path of ['../../etc/passwd', '/etc/passwd', 'package.json', '.forge/../.git/config'])
      expect((await app.inject(`/api/files?path=${encodeURIComponent(path)}`)).statusCode).toBe(
        404,
      );
  });

  it('needs the token when one is set', async () => {
    await app.close();
    await serve('s3cret-token');
    expect((await app.inject('/api/status')).statusCode).toBe(401);
    expect(
      (await app.inject({ url: '/api/status', headers: { authorization: 'Bearer nope' } }))
        .statusCode,
    ).toBe(401);
    const ok = await app.inject({
      url: '/api/status',
      headers: { authorization: 'Bearer s3cret-token' },
    });
    expect(ok.statusCode).toBe(200);
    expect((await app.inject('/api/status?token=s3cret-token')).statusCode).toBe(200);
  });

  it('409s actions that need a project', async () => {
    expect((await post('/api/run/resume', {})).statusCode).toBe(409);
  });
});

describe('live events and uploads', () => {
  it('streams new log events and run status over SSE', async () => {
    const address = await app.listen({ port: 0, host: '127.0.0.1' });
    const controller = new AbortController();
    const res = await fetch(`${address}/api/events/stream`, { signal: controller.signal });
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const reader = (res.body as ReadableStream<Uint8Array>).getReader();
    let text = '';
    const read = async (until: RegExp) => {
      while (!until.test(text)) text += new TextDecoder().decode((await reader.read()).value);
    };
    await read(/event: status/);
    await post('/api/run/start', { idea: 'An online store', mode: 'supervised' });
    await read(/event: forge\ndata: .*"intake recorded"/);
    expect(text).toMatch(/id: \d+\nevent: forge/);
    controller.abort();
  }, 60_000);

  it('saves uploaded requirement documents under docs/requirements/', async () => {
    const address = await app.listen({ port: 0, host: '127.0.0.1' });
    const form = new FormData();
    form.append('file', new Blob(['# Requirements\n']), '../../My Spec (v2).md');
    const res = await fetch(`${address}/api/uploads`, { method: 'POST', body: form });
    expect(await res.json()).toEqual({ files: ['docs/requirements/My-Spec-v2-.md'] });
  });
});
