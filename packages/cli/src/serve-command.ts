import { join } from 'node:path';

import { buildServer, RunControl } from '@sprintforge/server';
import type { Command } from 'commander';
import type { FastifyInstance } from 'fastify';

import type { CliDeps } from './program.js';

const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost']);

export interface ServeOptions {
  port: number;
  host: string;
  token?: string;
}

/** Starts the API and dashboard for the project in `root`. Returns the server (tests close it). */
export async function serve(
  deps: CliDeps,
  root: string,
  opts: ServeOptions,
): Promise<{ app: FastifyInstance; url: string; control: RunControl }> {
  if (!LOOPBACK.has(opts.host) && !opts.token)
    throw new Error(
      `Refusing to listen on ${opts.host} without a token. Set SPRINTFORGE_SERVER_TOKEN, or use --host 127.0.0.1.`,
    );
  const pluginDir = deps.pluginDir();
  const control = new RunControl({ root, pluginDir, makeRunner: deps.makeRunner, now: deps.now });
  await control.load();
  const app = await buildServer({
    control,
    dashboardDir: join(pluginDir, 'packages', 'dashboard', 'dist'),
    ...(opts.token ? { token: opts.token } : {}),
  });
  const url = await app.listen({ port: opts.port, host: opts.host });
  return { app, url, control };
}

export function addServeCommand(program: Command, deps: CliDeps, root: () => string): void {
  program
    .command('serve')
    .description('Start the dashboard and API for this project (gates wait for a person).')
    .option('--port <n>', 'port', (v) => Number(v), 4317)
    .option('--host <host>', 'interface to listen on', '127.0.0.1')
    .action(async (opts: { port: number; host: string }) => {
      const token = process.env.SPRINTFORGE_SERVER_TOKEN;
      const { url, control } = await serve(deps, root(), { ...opts, ...(token ? { token } : {}) });
      deps.out(`SprintForge dashboard: ${url}`);
      deps.out(`API: ${url}/api (OpenAPI at ${url}/api/openapi.json)`);
      if (!control.status().project) deps.out('No project here yet: start one from the dashboard.');
    });
}
