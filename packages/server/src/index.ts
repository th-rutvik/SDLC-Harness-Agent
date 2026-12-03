/**
 * @sprintforge/server — Fastify API, live event stream and Slack approvals (§20.1).
 */
export const packageName = '@sprintforge/server';

export { buildServer, type ServerOptions } from './app.js';
export { streamEvents, type StreamOptions } from './events-stream.js';
export { NotFoundError, safePath } from './read-model.js';
export { StartBodySchema, uploadName } from './routes/control-routes.js';
export {
  ConflictError,
  RunControl,
  type GateListener,
  type RunControlOptions,
  type RunStatus,
} from './run-control.js';
export { SlackIntegration, type SlackApi, type SlackOptions } from './slack/slack.js';
export { gateBlocks, sprintSummaryBlocks } from './slack/blocks.js';
