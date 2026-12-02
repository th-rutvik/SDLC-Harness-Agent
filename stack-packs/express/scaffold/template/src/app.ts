import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';

import type { Config } from './config.js';
import { notFound, problemHandler } from './lib/http-error.js';
import { healthRouter } from './modules/health/health.routes.js';

/** Builds the Express app without listening, so tests can drive it with supertest. */
export function createApp(config: Config): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));
  app.use(pinoHttp({ level: config.LOG_LEVEL }));

  app.use('/health', healthRouter);
  // Feature modules mount here, one router per module: app.use('/orders', ordersRouter);

  app.use(notFound);
  app.use(problemHandler);
  return app;
}
