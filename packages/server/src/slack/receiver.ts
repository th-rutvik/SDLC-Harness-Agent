import { isValidSlackRequest, type App, type Receiver } from '@slack/bolt';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

/** Parses a Slack request body: form-encoded (`payload=` JSON for interactivity) or JSON. */
export function parseSlackBody(
  raw: string,
  contentType: string | undefined,
): Record<string, unknown> {
  if (contentType?.includes('application/json')) return JSON.parse(raw) as Record<string, unknown>;
  const form = Object.fromEntries(new URLSearchParams(raw));
  return typeof form.payload === 'string'
    ? (JSON.parse(form.payload) as Record<string, unknown>)
    : form;
}

/**
 * A Bolt receiver mounted on the SprintForge Fastify server (HTTP mode), at `path`.
 * Every request must carry a valid Slack signature (signing secret, 5-minute window);
 * the `/api` token does not apply here.
 */
export class FastifyReceiver implements Receiver {
  private bolt: App | null = null;
  private readonly signingSecret: string;
  private readonly path: string;
  private readonly now: () => number;

  constructor(options: { signingSecret: string; path?: string; now?: () => number }) {
    this.signingSecret = options.signingSecret;
    this.path = options.path ?? '/slack/events';
    this.now = options.now ?? Date.now;
  }

  init(app: App): void {
    this.bolt = app;
  }

  start(): Promise<void> {
    return Promise.resolve();
  }

  stop(): Promise<void> {
    return Promise.resolve();
  }

  /** Registers the route (with raw-body parsers scoped to it). */
  async register(app: FastifyInstance): Promise<void> {
    await app.register((scope, _opts, done) => {
      for (const type of ['application/x-www-form-urlencoded', 'application/json'])
        scope.addContentTypeParser(type, { parseAs: 'string' }, (_req, body, next) => {
          next(null, body);
        });
      scope.post(this.path, (req, reply) => this.handle(req, reply));
      done();
    });
  }

  private async handle(req: FastifyRequest, reply: FastifyReply): Promise<unknown> {
    const raw = typeof req.body === 'string' ? req.body : '';
    const valid = isValidSlackRequest({
      signingSecret: this.signingSecret,
      body: raw,
      headers: {
        'x-slack-signature': String(req.headers['x-slack-signature'] ?? ''),
        'x-slack-request-timestamp': Number(req.headers['x-slack-request-timestamp'] ?? 0),
      },
      nowMilliseconds: this.now(),
    });
    if (!valid) return reply.code(401).send({ error: 'Invalid Slack signature' });
    const body = parseSlackBody(raw, req.headers['content-type']);
    if (body.type === 'url_verification') return reply.send({ challenge: body.challenge });
    if (!this.bolt) return reply.code(503).send({ error: 'Slack is not ready' });

    // Slack wants an answer within 3 s: Bolt listeners call ack() first, and we answer then.
    const state = { acked: false };
    const ack = (response?: unknown) => {
      if (state.acked) return Promise.resolve();
      state.acked = true;
      void (response === undefined ? reply.code(200).send() : reply.code(200).send(response));
      return Promise.resolve();
    };
    await this.bolt.processEvent({ body, ack });
    if (!state.acked) await ack();
    return reply;
  }
}
