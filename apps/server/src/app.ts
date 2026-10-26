import compress from '@fastify/compress';
import cors from '@fastify/cors';
import Fastify, { LogController, type FastifyServerOptions } from 'fastify';
import type { Env } from './env';
import { SwrCache } from './lib/cache';
import { SourceHealthRegistry } from './lib/health';
import { createHttpClient, type FetchLike } from './lib/http';
import { registerEventRoutes } from './routes/events';
import { registerStatusRoutes } from './routes/status';
import { createUsgsSource } from './sources/usgs/source';

export interface AppOptions {
  env: Env;
  /** Injected in tests to serve fixtures instead of calling upstream APIs. */
  fetch?: FetchLike;
  now?: () => number;
  logger?: FastifyServerOptions['logger'];
}

export async function buildApp({ env, fetch, now = Date.now, logger }: AppOptions) {
  const app = Fastify({
    logger: logger ?? { level: env.LOG_LEVEL },
    logController: new LogController({
      disableRequestLogging: env.LOG_LEVEL !== 'debug' && env.LOG_LEVEL !== 'trace',
    }),
  });

  await app.register(cors, { origin: env.CORS_ORIGINS, methods: ['GET'] });
  await app.register(compress, { global: true, threshold: 1024 });

  const http = createHttpClient({ userAgent: env.DATA_USER_AGENT, ...(fetch ? { fetch } : {}) });
  const cache = new SwrCache(256, now);
  const health = new SourceHealthRegistry(now);
  const usgs = createUsgsSource({ http, cache, health, now });

  registerEventRoutes(app, { usgs });
  registerStatusRoutes(app, { health });

  return app;
}
