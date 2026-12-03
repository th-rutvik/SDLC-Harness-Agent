import { createHmac } from 'node:crypto';
import { appendFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { forgePaths } from '@sprintforge/core';
import type { CommandRunner } from '@sprintforge/orchestrator';
import { fakeTeam } from '@sprintforge/orchestrator/testing';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildServer } from '../app.js';
import { RunControl } from '../run-control.js';
import { parseSlackBody } from './receiver.js';
import { SlackIntegration, type SlackApi } from './slack.js';

const pluginDir = fileURLToPath(new URL('../../../../', import.meta.url));
const SECRET = 'test-signing-secret';
const NOW = Date.parse('2026-12-03T10:00:00Z');
const allPass: CommandRunner = () => Promise.resolve({ code: 0, output: 'ok' });

let root: string;
let control: RunControl;
let app: FastifyInstance;
let calls: { method: keyof SlackApi; args: Record<string, unknown> }[];

const fakeApi = (): SlackApi => {
  const record =
    (method: keyof SlackApi) =>
    (args: object): Promise<unknown> => {
      calls.push({ method, args: args as Record<string, unknown> });
      return Promise.resolve({ ok: true, ts: '1700000000.000100' });
    };
  return {
    postMessage: record('postMessage'),
    update: record('update'),
    openView: record('openView'),
    postEphemeral: record('postEphemeral'),
  };
};

async function serve(approvers: string[] = []) {
  control = new RunControl({
    root,
    pluginDir,
    makeRunner: () => fakeTeam(),
    now: () => new Date(NOW),
    commandRunner: allPass,
  });
  await control.load();
  app = await buildServer({
    control,
    slack: {
      botToken: 'xoxb-test',
      channel: 'C123',
      mode: { kind: 'http', signingSecret: SECRET, now: () => NOW },
      approvers,
      dashboardUrl: 'http://127.0.0.1:4317',
      pollMs: 60_000,
      api: fakeApi(),
    },
  });
}

/** A request signed the way Slack signs it (v0, HMAC-SHA256 over "v0:<ts>:<body>"). */
function signed(body: string, contentType = 'application/x-www-form-urlencoded', secret = SECRET) {
  const ts = String(Math.floor(NOW / 1000));
  const base = ['v0', ts, body].join(':');
  const signature = `v0=${createHmac('sha256', secret).update(base).digest('hex')}`;
  return app.inject({
    method: 'POST',
    url: '/slack/events',
    payload: body,
    headers: {
      'content-type': contentType,
      'x-slack-request-timestamp': ts,
      'x-slack-signature': signature,
    },
  });
}

const interaction = (payload: object) =>
  signed(new URLSearchParams({ payload: JSON.stringify(payload) }).toString());

const click = (actionId: string, gate: string, user = 'U_DANA') =>
  interaction({
    type: 'block_actions',
    team: { id: 'T1', domain: 'acme' },
    user: { id: user, name: 'dana', team_id: 'T1' },
    api_app_id: 'A1',
    token: 'legacy',
    trigger_id: 'trigger-1',
    container: { type: 'message', message_ts: '1700000000.000100', channel_id: 'C123' },
    channel: { id: 'C123', name: 'forge' },
    message: {
      ts: '1700000000.000100',
      text: 'gate',
      blocks: [{ type: 'section' }, { type: 'actions' }],
    },
    response_url: 'https://hooks.slack.com/actions/T1/1/x',
    actions: [
      {
        type: 'button',
        action_id: actionId,
        block_id: `gate_${gate}`,
        value: gate,
        action_ts: '1',
      },
    ],
  });

const posted = () => calls.filter((c) => c.method === 'postMessage');

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'forge-slack-'));
  calls = [];
  await serve();
});

afterEach(async () => {
  await control.idle();
  await app.close();
  await rm(root, { recursive: true, force: true });
});

async function startAtG1() {
  await control.start({ idea: 'An online store', mode: 'supervised', aiBudgetUsd: 50 });
  await control.idle();
  expect(control.status().state?.pendingGate).toBe('G1');
}

describe('Slack approvals (Phase 8 done-when)', () => {
  it('posts each waiting gate with buttons and approves from a button click', async () => {
    await startAtG1();
    const message = posted().at(-1)?.args;
    expect(message).toMatchObject({ channel: 'C123', text: 'G1 is waiting for a decision' });
    expect(JSON.stringify(message?.blocks)).toContain('"action_id":"forge_approve","value":"G1"');

    const res = await click('forge_approve', 'G1');
    expect(res.statusCode).toBe(200);
    await control.idle();
    expect(control.status().state?.pendingGate).toBe('G2');
    const update = calls.find((c) => c.method === 'update')?.args;
    expect(JSON.stringify(update?.blocks)).toContain('G1 approved by <@U_DANA>');
    expect(JSON.stringify(update?.blocks)).not.toContain('"type":"actions"');
    expect(posted().at(-1)?.args.text).toBe('G2 is waiting for a decision');
  }, 30_000);

  it('opens a form for "Request changes" and turns the answer into a change request', async () => {
    await startAtG1();
    await click('forge_request_changes', 'G1');
    const view = calls.find((c) => c.method === 'openView')?.args as {
      trigger_id: string;
      view: { private_metadata: string };
    };
    expect(view.trigger_id).toBe('trigger-1');
    const metadata = view.view.private_metadata;

    const submit = (text: string) =>
      interaction({
        type: 'view_submission',
        team: { id: 'T1' },
        user: { id: 'U_DANA', name: 'dana' },
        api_app_id: 'A1',
        token: 'legacy',
        trigger_id: 'trigger-2',
        view: {
          id: 'V1',
          callback_id: 'forge_changes_modal',
          private_metadata: metadata,
          state: { values: { feedback: { text: { type: 'plain_text_input', value: text } } } },
        },
      });
    const empty = await submit(' ');
    expect(empty.json()).toMatchObject({ response_action: 'errors' });

    expect((await submit('Add a role-based admin area')).statusCode).toBe(200);
    await control.idle();
    expect(control.status().state?.pendingGate).toBe('G1');
    const update = calls.find((c) => c.method === 'update')?.args;
    expect(JSON.stringify(update?.blocks)).toContain('Changes requested at *G1* by <@U_DANA>');
    const changes = await app.inject('/api/changes');
    expect(changes.json()).toEqual([
      expect.objectContaining({ id: 'CR-001', requestedBy: 'slack:U_DANA' }),
    ]);
  }, 30_000);

  it('lets only listed approvers decide, and refuses a gate that is not waiting', async () => {
    await app.close();
    await serve(['U_LEAD']);
    await startAtG1();

    await click('forge_approve', 'G1', 'U_INTERN');
    expect(calls.at(-1)).toMatchObject({ method: 'postEphemeral', args: { user: 'U_INTERN' } });
    expect(control.status().state?.pendingGate).toBe('G1');

    await click('forge_approve', 'G2', 'U_LEAD');
    expect(calls.at(-1)?.args.text).toMatch(/Could not approve G2: G2 is not waiting/);
  }, 30_000);

  it('posts a summary when a sprint finishes', async () => {
    await startAtG1();
    const event = {
      at: new Date(NOW).toISOString(),
      from: 'SPRINT.RETRO',
      to: 'SPRINT.SPRINT_REVIEW',
      by: 'orchestrator',
      summary: 'sprint 0 green',
    };
    await appendFile(join(root, forgePaths.events), `${JSON.stringify(event)}\n`);
    // The integration checks the event log on an interval; run one check directly.
    const watcher = new SlackIntegration(control, {
      botToken: 'xoxb-test',
      channel: 'C123',
      mode: { kind: 'http', signingSecret: SECRET },
      api: fakeApi(),
    });
    await watcher.checkSprints();
    expect(posted().at(-1)?.args.text).toBe('Sprint 0 finished (green)');
  }, 30_000);
});

describe('Slack request checks', () => {
  it('answers the URL verification challenge and rejects bad signatures', async () => {
    const challenge = await signed(
      JSON.stringify({ type: 'url_verification', challenge: 'abc' }),
      'application/json',
    );
    expect(challenge.json()).toEqual({ challenge: 'abc' });
    const forged = await signed(
      'payload=%7B%7D',
      'application/x-www-form-urlencoded',
      'wrong-secret',
    );
    expect(forged.statusCode).toBe(401);
  });

  it('parses form and JSON bodies', () => {
    expect(parseSlackBody('payload=%7B%22type%22%3A%22x%22%7D', undefined)).toEqual({ type: 'x' });
    expect(parseSlackBody('{"type":"y"}', 'application/json')).toEqual({ type: 'y' });
  });
});
