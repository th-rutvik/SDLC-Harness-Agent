import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

import { App, type BlockAction, type ButtonAction } from '@slack/bolt';
import { forgePaths, readEvents, type GateId } from '@sprintforge/core';
import type { FastifyInstance } from 'fastify';

import { ConflictError, type RunControl } from '../run-control.js';
import {
  ACTION_APPROVE,
  ACTION_REQUEST_CHANGES,
  changesModal,
  decidedBlocks,
  FEEDBACK_BLOCK,
  FEEDBACK_INPUT,
  gateBlocks,
  sprintSummaryBlocks,
  VIEW_CHANGES,
} from './blocks.js';
import { FastifyReceiver } from './receiver.js';

type Blocks = Record<string, unknown>[];

/** The Slack Web API calls the integration makes (tests pass a fake). */
export interface SlackApi {
  postMessage(args: { channel: string; text: string; blocks: Blocks }): Promise<unknown>;
  update(args: { channel: string; ts: string; text: string; blocks: Blocks }): Promise<unknown>;
  openView(args: { trigger_id: string; view: ReturnType<typeof changesModal> }): Promise<unknown>;
  postEphemeral(args: { channel: string; user: string; text: string }): Promise<unknown>;
}

export interface SlackOptions {
  botToken: string;
  channel: string;
  /** Socket Mode needs no public URL (the default for a local server); HTTP needs one. */
  mode:
    | { kind: 'socket'; appToken: string }
    | { kind: 'http'; signingSecret: string; now?: () => number };
  /** Slack user IDs allowed to decide gates. Empty: anyone in the channel. */
  approvers?: readonly string[];
  dashboardUrl?: string;
  /** How often to look for finished sprints in the event log. */
  pollMs?: number;
  api?: SlackApi;
}

interface ModalMetadata {
  gate: GateId;
  channel: string;
  ts: string;
}

/**
 * Slack approvals (§20.1): a message with Approve / Request changes buttons whenever a gate
 * waits, a feedback form for change requests, and a summary when each sprint finishes.
 */
export class SlackIntegration {
  readonly bolt: App;
  private readonly control: RunControl;
  private readonly options: SlackOptions;
  private readonly receiver: FastifyReceiver | null;
  private readonly api: SlackApi;
  private watcher: ReturnType<typeof setInterval> | null = null;
  private seenEvents = 0;

  constructor(control: RunControl, options: SlackOptions) {
    this.control = control;
    this.options = options;
    const { mode } = options;
    this.receiver =
      mode.kind === 'http'
        ? new FastifyReceiver({
            signingSecret: mode.signingSecret,
            ...(mode.now ? { now: mode.now } : {}),
          })
        : null;
    // Our own authorize: one workspace, one bot token, and no auth.test round trip per request.
    const authorize = () => Promise.resolve({ botToken: options.botToken });
    this.bolt = this.receiver
      ? new App({ authorize, receiver: this.receiver })
      : new App({ authorize, appToken: (mode as { appToken: string }).appToken, socketMode: true });
    this.api = options.api ?? this.webApi();
    this.listen();
  }

  /** HTTP mode: mounts POST /slack/events. Socket mode: connects to Slack. Then starts notifying. */
  async start(app: FastifyInstance): Promise<void> {
    if (this.receiver) await this.receiver.register(app);
    else await this.bolt.start();
    this.control.onGate((gate, summary) => this.notifyGate(gate, summary));
    this.seenEvents = (await readEvents(this.control.root).catch(() => [])).length;
    this.watcher = setInterval(() => void this.checkSprints(), this.options.pollMs ?? 2000);
  }

  async stop(): Promise<void> {
    if (this.watcher) clearInterval(this.watcher);
    if (!this.receiver) await this.bolt.stop();
  }

  async notifyGate(gate: GateId, summary: string): Promise<void> {
    await this.api.postMessage({
      channel: this.options.channel,
      text: `${gate} is waiting for a decision`,
      blocks: gateBlocks(gate, summary, this.context()),
    });
  }

  /** Posts a summary for each sprint that finished since the last check (event "sprint N ..."). */
  async checkSprints(): Promise<void> {
    const events = await readEvents(this.control.root).catch(() => []);
    const fresh = events.slice(this.seenEvents);
    this.seenEvents = events.length;
    for (const event of fresh) {
      const match = /^sprint (\d+) (green|not green)/.exec(event.summary);
      if (!match || !event.from.endsWith('RETRO')) continue;
      const sprint = Number(match[1]);
      const gates = await readFile(
        join(this.control.root, forgePaths.sprints, `sprint-${String(sprint)}`, 'quality-gates.md'),
        'utf8',
      ).catch(() => '');
      await this.api.postMessage({
        channel: this.options.channel,
        text: `Sprint ${String(sprint)} finished (${match[2] ?? ''})`,
        blocks: sprintSummaryBlocks(sprint, `${event.summary}\n\n${gates}`.trim(), this.context()),
      });
    }
  }

  private context() {
    return {
      project: basename(this.control.root),
      ...(this.options.dashboardUrl ? { dashboardUrl: this.options.dashboardUrl } : {}),
    };
  }

  private allowed(user: string): boolean {
    const approvers = this.options.approvers ?? [];
    return approvers.length === 0 || approvers.includes(user);
  }

  private listen(): void {
    this.bolt.action<BlockAction<ButtonAction>>(ACTION_APPROVE, async ({ ack, body, action }) => {
      await ack();
      await this.onApprove(body, action.value as GateId);
    });
    this.bolt.action<BlockAction<ButtonAction>>(
      ACTION_REQUEST_CHANGES,
      async ({ ack, body, action }) => {
        await ack();
        await this.onRequestChanges(body, action.value as GateId);
      },
    );
    this.bolt.action('forge_open_dashboard', async ({ ack }) => {
      await ack();
    });
    this.bolt.view(VIEW_CHANGES, async ({ ack, view, body }) => {
      const text = view.state.values[FEEDBACK_BLOCK]?.[FEEDBACK_INPUT]?.value?.trim() ?? '';
      if (text.length < 3) {
        await ack({
          response_action: 'errors',
          errors: { [FEEDBACK_BLOCK]: 'Describe the change.' },
        });
        return;
      }
      await ack();
      await this.onChangesSubmitted(
        body.user.id,
        JSON.parse(view.private_metadata) as ModalMetadata,
        text,
      );
    });
  }

  private async refuse(channel: string, user: string, text: string): Promise<void> {
    await this.api.postEphemeral({ channel, user, text });
  }

  private where(body: BlockAction) {
    return {
      user: body.user.id,
      channel: body.channel?.id ?? this.options.channel,
      ts: body.message?.ts ?? '',
      blocks: (body.message?.blocks ?? []) as Blocks,
    };
  }

  private async onApprove(body: BlockAction, gate: GateId): Promise<void> {
    const { user, channel, ts, blocks } = this.where(body);
    if (!this.allowed(user))
      return this.refuse(channel, user, `You are not on the approver list for this project.`);
    try {
      this.control.approve(gate, `slack:${body.user.name ?? user}`);
    } catch (error) {
      if (!(error instanceof ConflictError)) throw error;
      return this.refuse(channel, user, `Could not approve ${gate}: ${error.message}`);
    }
    await this.api.update({
      channel,
      ts,
      text: `${gate} approved`,
      blocks: decidedBlocks(blocks, `:white_check_mark: ${gate} approved by <@${user}>`),
    });
  }

  private async onRequestChanges(body: BlockAction, gate: GateId): Promise<void> {
    const { user, channel, ts } = this.where(body);
    if (!this.allowed(user))
      return this.refuse(channel, user, `You are not on the approver list for this project.`);
    await this.api.openView({
      trigger_id: body.trigger_id,
      view: changesModal(gate, { channel, ts }),
    });
  }

  private async onChangesSubmitted(user: string, meta: ModalMetadata, text: string): Promise<void> {
    if (!this.allowed(user)) return;
    try {
      this.control.requestChanges(meta.gate, text, `slack:${user}`);
    } catch (error) {
      if (!(error instanceof ConflictError)) throw error;
      return this.refuse(
        meta.channel,
        user,
        `Could not request changes at ${meta.gate}: ${error.message}`,
      );
    }
    await this.api.update({
      channel: meta.channel,
      ts: meta.ts,
      text: `Changes requested at ${meta.gate}`,
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `:memo: Changes requested at *${meta.gate}* by <@${user}>`,
          },
        },
        { type: 'section', text: { type: 'mrkdwn', text: `> ${text.replaceAll('\n', '\n> ')}` } },
      ],
    });
  }

  private webApi(): SlackApi {
    const client = this.bolt.client;
    const token = this.options.botToken;
    return {
      postMessage: (args) => client.chat.postMessage({ ...args, token }),
      update: (args) => client.chat.update({ ...args, token }),
      openView: (args) => client.views.open({ ...args, token }),
      postEphemeral: (args) => client.chat.postEphemeral({ ...args, token }),
    };
  }
}
