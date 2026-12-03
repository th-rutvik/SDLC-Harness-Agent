import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import {
  listArtifacts,
  listChanges,
  listSprints,
  listTickets,
  mimeType,
  readArtifact,
  readArtifactVersion,
  readBaselines,
  readChange,
  readEventLog,
  readProjectFile,
  readSprint,
  readTicket,
  readTraceability,
  readUsageReport,
} from '../read-model.js';
import type { RunControl } from '../run-control.js';

const PathQuery = z.object({ path: z.string().min(1) });

/** Read-only views of the project: artifacts, tickets, sprints, CRs, traceability, usage, logs. */
export function projectRoutes(control: RunControl): FastifyPluginAsyncZod {
  return (app) => {
    const root = control.root;

    app.get('/artifacts', { schema: { tags: ['artifacts'] } }, () => listArtifacts(root));
    app.get('/artifact', { schema: { tags: ['artifacts'], querystring: PathQuery } }, (req) =>
      readArtifact(root, req.query.path),
    );
    app.get(
      '/artifact/version',
      {
        schema: {
          tags: ['artifacts'],
          querystring: PathQuery.extend({ version: z.string().regex(/^\d+\.\d+\.\d+/) }),
        },
      },
      async (req) => ({ text: await readArtifactVersion(root, req.query.path, req.query.version) }),
    );
    app.get('/baselines', { schema: { tags: ['artifacts'] } }, () => readBaselines(root));

    app.get('/tickets', { schema: { tags: ['tickets'] } }, () => listTickets(root));
    app.get(
      '/tickets/:id',
      { schema: { tags: ['tickets'], params: z.object({ id: z.string() }) } },
      (req) => readTicket(root, req.params.id),
    );

    app.get('/sprints', { schema: { tags: ['sprints'] } }, () => listSprints(root));
    app.get(
      '/sprints/:sprint',
      {
        schema: { tags: ['sprints'], params: z.object({ sprint: z.coerce.number().int().min(0) }) },
      },
      (req) => readSprint(root, req.params.sprint),
    );

    app.get('/changes', { schema: { tags: ['changes'] } }, () => listChanges(root));
    app.get(
      '/changes/:id',
      { schema: { tags: ['changes'], params: z.object({ id: z.string().regex(/^CR-\d{3,}$/) }) } },
      (req) => readChange(root, req.params.id),
    );

    app.get('/traceability', { schema: { tags: ['traceability'] } }, () => readTraceability(root));
    app.get('/usage', { schema: { tags: ['logs'] } }, () => readUsageReport(root));
    app.get(
      '/events',
      {
        schema: {
          tags: ['logs'],
          querystring: z.object({ since: z.coerce.number().int().min(0).default(0) }),
        },
      },
      (req) => readEventLog(root, req.query.since),
    );

    /** Raw files under `.forge/` or `docs/` (reports, demo videos, diffs). */
    app.get(
      '/files',
      { schema: { tags: ['files'], querystring: PathQuery } },
      async (req, reply) => {
        const body = await readProjectFile(root, req.query.path);
        return reply.type(mimeType(req.query.path)).send(body);
      },
    );
    return Promise.resolve();
  };
}
