import { readEvents } from '@sprintforge/core';
import type { FastifyReply, FastifyRequest } from 'fastify';

import type { RunControl } from './run-control.js';

export interface StreamOptions {
  /** How often to look for new events in `.forge/logs/events.jsonl`. */
  pollMs: number;
  heartbeatMs: number;
}

/**
 * Server-sent events (§20.1): every new line of the event log, plus a `status` message
 * whenever the run status changes. The log is the source of truth, so events written by the
 * CLI in another process also reach the dashboard. Resumes from `Last-Event-ID`.
 */
export function streamEvents(
  control: RunControl,
  request: FastifyRequest,
  reply: FastifyReply,
  options: StreamOptions,
): void {
  const lastId = Number(
    request.headers['last-event-id'] ?? (request.query as { since?: string }).since ?? 0,
  );
  let sent = Number.isFinite(lastId) && lastId > 0 ? lastId : 0;
  let lastStatus = '';
  let busy = false;

  reply.hijack();
  reply.raw.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
  });

  const write = (event: string, data: unknown, id?: number) => {
    const idLine = id === undefined ? '' : `id: ${String(id)}\n`;
    reply.raw.write(`${idLine}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const events = await readEvents(control.root).catch(() => []);
      for (const [i, event] of events.slice(sent).entries()) write('forge', event, sent + i + 1);
      sent = Math.max(sent, events.length);
      const status = JSON.stringify(control.status());
      if (status !== lastStatus) {
        lastStatus = status;
        write('status', JSON.parse(status));
      }
    } finally {
      busy = false;
    }
  };

  const poll = setInterval(() => void tick(), options.pollMs);
  const heartbeat = setInterval(() => reply.raw.write(': keep-alive\n\n'), options.heartbeatMs);
  void tick();
  request.raw.on('close', () => {
    clearInterval(poll);
    clearInterval(heartbeat);
  });
}
