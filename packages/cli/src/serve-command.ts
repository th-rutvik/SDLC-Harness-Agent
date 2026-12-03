import { join } from 'node:path';

import { readConfig } from '@sprintforge/orchestrator';
import { fakeTeam } from '@sprintforge/orchestrator/testing';
import { buildServer, RunControl, type SlackOptions } from '@sprintforge/server';
import type { Command } from 'commander';
import type { FastifyInstance } from 'fastify';

import { requireModelAccess, type CliDeps } from './program.js';

const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost']);

/**
 * Slack settings from the environment (docs/slack.md). Tokens only ever come from the
 * environment; the channel and approvers may also come from `.forge/config.json`
 * (`integrations.slack`). Returns null when Slack is not configured.
 */
function slackMode(env: NodeJS.ProcessEnv): SlackOptions['mode'] {
  if (env.SLACK_APP_TOKEN) return { kind: 'socket', appToken: env.SLACK_APP_TOKEN };
  if (env.SLACK_SIGNING_SECRET) return { kind: 'http', signingSecret: env.SLACK_SIGNING_SECRET };
  throw new Error('Slack needs SLACK_APP_TOKEN (Socket Mode) or SLACK_SIGNING_SECRET (HTTP mode).');
}

function slackApprovers(env: NodeJS.ProcessEnv, fromConfig: unknown): string[] {
  let listed: string[] = [];
  if (env.SLACK_APPROVERS) listed = env.SLACK_APPROVERS.split(',');
  else if (Array.isArray(fromConfig)) listed = fromConfig.map(String);
  return listed.map((a) => a.trim()).filter((a) => a !== '');
}

export function slackFromEnv(
  env: NodeJS.ProcessEnv,
  fromConfig: { channel?: unknown; approvers?: unknown } = {},
  dashboardUrl?: string,
): SlackOptions | null {
  const botToken = env.SLACK_BOT_TOKEN;
  if (!botToken) return null;
  const configured = typeof fromConfig.channel === 'string' ? fromConfig.channel : '';
  const channel = env.SLACK_CHANNEL_ID ?? configured;
  if (!channel) throw new Error('SLACK_BOT_TOKEN is set but no channel: set SLACK_CHANNEL_ID.');
  return {
    botToken,
    channel,
    mode: slackMode(env),
    approvers: slackApprovers(env, fromConfig.approvers),
    ...(dashboardUrl ? { dashboardUrl } : {}),
  };
}

export interface ServeOptions {
  port: number;
  host: string;
  token?: string;
  /** A scripted team that writes sample artifacts and code without calling a model. */
  demo?: boolean;
  /** Environment to read Slack settings from (tests). */
  env?: NodeJS.ProcessEnv;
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
  const control = new RunControl({
    root,
    pluginDir,
    makeRunner: opts.demo ? () => fakeTeam() : deps.makeRunner,
    now: deps.now,
    // Demo mode skips real lint/test/build commands: the scripted code is not a real app.
    ...(opts.demo ? { commandRunner: () => Promise.resolve({ code: 0, output: 'demo' }) } : {}),
  });
  await control.load();
  const config = await readConfig(root);
  const slack = slackFromEnv(
    opts.env ?? process.env,
    config.integrations.slack ?? {},
    `http://${opts.host === '::1' ? '[::1]' : opts.host}:${String(opts.port)}`,
  );
  const app = await buildServer({
    control,
    dashboardDir: join(pluginDir, 'packages', 'dashboard', 'dist'),
    ...(opts.token ? { token: opts.token } : {}),
    ...(slack ? { slack } : {}),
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
    .option('--demo', 'scripted team, no model calls (try the dashboard in an empty folder)')
    .action(async (opts: { port: number; host: string; demo?: boolean }) => {
      if (!opts.demo) requireModelAccess(deps);
      const token = process.env.SPRINTFORGE_SERVER_TOKEN;
      const { url, control } = await serve(deps, root(), { ...opts, ...(token ? { token } : {}) });
      deps.out(
        `SprintForge dashboard: ${url}${opts.demo ? ' (demo: scripted team, no model calls)' : ''}`,
      );
      deps.out(`API: ${url}/api (OpenAPI at ${url}/api/openapi.json)`);
      if (!control.status().project) deps.out('No project here yet: start one from the dashboard.');
      if (process.env.SLACK_BOT_TOKEN) deps.out('Slack approvals: on (see docs/slack.md).');
    });
}
