import { createWriteStream } from 'node:fs';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { pipeline } from 'node:stream/promises';

import { DeliveryModeSchema, forgePaths, GATES } from '@sprintforge/core';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { streamEvents, type StreamOptions } from '../events-stream.js';
import { readSettings, writeSettings } from '../read-model.js';
import type { RunControl } from '../run-control.js';

const ChangeDecisionSchema = z.enum(['approve_now', 'approve_later', 'reject', 'pause']);
const Accepted = { 202: z.object({ accepted: z.literal(true) }) };
const accepted = { accepted: true as const };

export const StartBodySchema = z.object({
  idea: z.string().min(1).optional(),
  docs: z.array(z.string().min(1)).optional(),
  existingRepo: z.string().min(1).optional(),
  summary: z.string().optional(),
  mode: DeliveryModeSchema.optional(),
  aiBudgetUsd: z.number().positive().optional(),
  sprintCapacity: z.number().int().positive().optional(),
});

/** Uploaded requirement documents go to `docs/requirements/` with a safe file name. */
export function uploadName(filename: string): string {
  const name = basename(filename)
    .replace(/[^\w.-]+/g, '-')
    .replace(/^[.-]+/, '');
  if (name === '') throw new Error('Bad file name');
  return name;
}

/** Run control (§20.1): start, pause, resume, mode, budget, gate decisions, CRs, settings. */
export function controlRoutes(control: RunControl, stream: StreamOptions): FastifyPluginAsyncZod {
  return (app) => {
    const by = (name?: string) => name ?? 'dashboard';

    app.get('/status', { schema: { tags: ['run'] } }, () => control.status());
    app.get('/events/stream', { schema: { tags: ['logs'] } }, (req, reply) => {
      streamEvents(control, req, reply, stream);
    });

    app.get('/approvals', { schema: { tags: ['approvals'] } }, async () => {
      const pending = await control.pendingGateSummary();
      return pending ? [pending] : [];
    });
    app.post(
      '/approvals/:gate',
      {
        schema: {
          tags: ['approvals'],
          params: z.object({ gate: z.enum(GATES) }),
          body: z.discriminatedUnion('decision', [
            z.object({ decision: z.literal('approve'), by: z.string().optional() }),
            z.object({
              decision: z.literal('request_changes'),
              feedback: z.string().min(1),
              by: z.string().optional(),
            }),
          ]),
          response: Accepted,
        },
      },
      (req, reply) => {
        const body = req.body;
        if (body.decision === 'approve') control.approve(req.params.gate, by(body.by));
        else control.requestChanges(req.params.gate, body.feedback, by(body.by));
        reply.code(202);
        return accepted;
      },
    );

    app.post(
      '/run/start',
      { schema: { tags: ['run'], body: StartBodySchema, response: Accepted } },
      async (req, reply) => {
        const { idea, docs, existingRepo, summary, mode, aiBudgetUsd, sprintCapacity } = req.body;
        await control.start({
          ...(idea ? { idea } : {}),
          ...(docs ? { docs } : {}),
          ...(existingRepo ? { existingRepo } : {}),
          ...(summary ? { summary } : {}),
          ...(mode ? { mode } : {}),
          ...(aiBudgetUsd ? { aiBudgetUsd } : {}),
          ...(sprintCapacity ? { sprintCapacity } : {}),
        });
        reply.code(202);
        return accepted;
      },
    );
    app.post('/run/resume', { schema: { tags: ['run'], response: Accepted } }, (_req, reply) => {
      control.resume();
      reply.code(202);
      return accepted;
    });
    app.post('/run/pause', { schema: { tags: ['run'], response: Accepted } }, (_req, reply) => {
      control.pause();
      reply.code(202);
      return accepted;
    });
    app.put(
      '/mode',
      { schema: { tags: ['run'], body: z.object({ mode: DeliveryModeSchema }) } },
      async (req) => {
        await control.setMode(req.body.mode);
        return control.status();
      },
    );
    app.put(
      '/budget',
      {
        schema: { tags: ['run'], body: z.object({ budgetUsd: z.number().positive().nullable() }) },
      },
      async (req) => {
        await control.setBudget(req.body.budgetUsd);
        return control.status();
      },
    );

    app.post(
      '/changes',
      {
        schema: {
          tags: ['changes'],
          body: z.object({
            request: z.string().min(1),
            decision: ChangeDecisionSchema.optional(),
            by: z.string().optional(),
          }),
          response: Accepted,
        },
      },
      (req, reply) => {
        control.changeRequest(req.body.request, by(req.body.by), req.body.decision);
        reply.code(202);
        return accepted;
      },
    );
    app.post(
      '/changes/:id/decision',
      {
        schema: {
          tags: ['changes'],
          params: z.object({ id: z.string().regex(/^CR-\d{3,}$/) }),
          body: z.object({ decision: ChangeDecisionSchema.exclude(['pause']) }),
          response: Accepted,
        },
      },
      (req, reply) => {
        control.decideChange(req.params.id, req.body.decision);
        reply.code(202);
        return accepted;
      },
    );

    app.get('/settings', { schema: { tags: ['settings'] } }, async () => ({
      config: await readSettings(control.root),
      toolchain: await readFile(join(control.root, forgePaths.toolchain), 'utf8')
        .then((t) => JSON.parse(t) as unknown)
        .catch(() => null),
      stackPacks: await readdir(join(control.pluginDir, 'stack-packs')).catch(() => []),
      agents: (await readdir(join(control.pluginDir, 'agents')).catch(() => []))
        .filter((f) => f.endsWith('.md'))
        .map((f) => f.slice(0, -3))
        .toSorted((a, b) => a.localeCompare(b)),
    }));
    app.put(
      '/settings',
      { schema: { tags: ['settings'], body: z.record(z.string(), z.unknown()) } },
      (req) => writeSettings(control.root, req.body),
    );

    app.post('/uploads', { schema: { tags: ['run'] } }, async (req) => {
      const dir = join(control.root, 'docs', 'requirements');
      await mkdir(dir, { recursive: true });
      const saved: string[] = [];
      for await (const part of req.files()) {
        const name = uploadName(part.filename);
        await pipeline(part.file, createWriteStream(join(dir, name)));
        saved.push(`docs/requirements/${name}`);
      }
      return { files: saved };
    });
    return Promise.resolve();
  };
}
