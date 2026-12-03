import { timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';

import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import swagger from '@fastify/swagger';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';

import type { StreamOptions } from './events-stream.js';
import { NotFoundError } from './read-model.js';
import { controlRoutes } from './routes/control-routes.js';
import { projectRoutes } from './routes/project-routes.js';
import { ConflictError, type RunControl } from './run-control.js';
import { SlackIntegration, type SlackOptions } from './slack/slack.js';

export interface ServerOptions {
  control: RunControl;
  /** Built dashboard (`packages/dashboard/dist`), served at `/` when present. */
  dashboardDir?: string;
  /** When set, every `/api` request needs `Authorization: Bearer <token>` (or `?token=` for SSE). */
  token?: string;
  stream?: Partial<StreamOptions>;
  logger?: boolean;
  /** Slack approvals and sprint summaries (Socket Mode, or HTTP at POST /slack/events). */
  slack?: SlackOptions;
}

function sameSecret(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

function presentedToken(req: FastifyRequest): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice('Bearer '.length);
  const query = req.query as { token?: unknown } | undefined;
  return typeof query?.token === 'string' ? query.token : null;
}

function statusFor(error: unknown): number {
  if (error instanceof NotFoundError) return 404;
  if (error instanceof ConflictError) return 409;
  if (hasZodFastifySchemaValidationErrors(error)) return 400;
  const code = (error as { statusCode?: unknown }).statusCode;
  return typeof code === 'number' && code >= 400 && code < 500 ? code : 500;
}

/** The SprintForge API (§20.1). Binds nothing: call `listen` on the result. */
export async function buildServer(options: ServerOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger: options.logger ?? false });
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(swagger, {
    openapi: { info: { title: 'SprintForge API', version: '0.1.0' } },
    transform: jsonSchemaTransform,
  });
  await app.register(multipart, { limits: { fileSize: 50 * 1024 * 1024, files: 20 } });

  app.setErrorHandler((error, _req, reply) => {
    const status = statusFor(error);
    if (status === 500) app.log.error(error);
    const message = error instanceof Error ? error.message : String(error);
    return reply
      .code(status)
      .send({ error: status === 500 ? 'Internal error' : message, detail: message });
  });

  const token = options.token;
  const stream: StreamOptions = { pollMs: 1000, heartbeatMs: 15_000, ...options.stream };
  await app.register(
    async (api) => {
      if (token)
        api.addHook('onRequest', async (req, reply) => {
          const given = presentedToken(req);
          if (!given || !sameSecret(given, token))
            await reply.code(401).send({ error: 'Unauthorized' });
        });
      await api.register(projectRoutes(options.control));
      await api.register(controlRoutes(options.control, stream));
      api.get('/openapi.json', { schema: { hide: true } }, () => app.swagger());
    },
    { prefix: '/api' },
  );

  if (options.slack) {
    // Outside /api: Slack requests carry a Slack signature, not the dashboard token.
    const slack = new SlackIntegration(options.control, options.slack);
    await slack.start(app);
    app.addHook('onClose', () => slack.stop());
  }

  if (options.dashboardDir && existsSync(options.dashboardDir)) {
    await app.register(fastifyStatic, { root: options.dashboardDir, wildcard: false });
    // Client-side routes (TanStack Router) fall back to index.html.
    app.setNotFoundHandler((req, reply) =>
      req.url.startsWith('/api/')
        ? reply.code(404).send({ error: 'Not found' })
        : reply.sendFile('index.html'),
    );
  }
  return app;
}
