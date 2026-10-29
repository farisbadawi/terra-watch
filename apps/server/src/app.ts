import compress from '@fastify/compress';
import cors from '@fastify/cors';
import Fastify, { LogController, type FastifyServerOptions } from 'fastify';
import type { Env } from './env';
import { SwrCache } from './lib/cache';
import { SourceHealthRegistry } from './lib/health';
import { createHttpClient, type FetchLike } from './lib/http';
import { registerEventRoutes } from './routes/events';
import { registerLiveRoutes } from './routes/live';
import { registerStatusRoutes } from './routes/status';
import { registerStormCheckRoutes } from './routes/stormcheck';
import { registerTileRoutes } from './routes/tiles';
import { registerWeatherRoutes } from './routes/weather';
import { createGfsSource } from './sources/gfs/source';
import { createLiveSources } from './sources/live';
import { createStormCheck } from './sources/stormcheck/check';
import { createTileSource } from './sources/tiles/source';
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
  const cache = new SwrCache(512, now);
  const health = new SourceHealthRegistry(now);
  const usgs = createUsgsSource({ http, cache, health, now });
  const disk = env.CACHE_DIR ? { cacheDir: env.CACHE_DIR } : {};
  const live = createLiveSources({ http, cache, health, now, ...disk });
  const gfs = createGfsSource({ http, cache, health, now, ...disk });

  registerEventRoutes(app, { usgs });
  registerLiveRoutes(app, { live });
  registerWeatherRoutes(app, { gfs });
  registerStormCheckRoutes(app, { check: createStormCheck({ http, health, live, now }) });
  registerStatusRoutes(app, { health });
  const tiles = createTileSource({
    fetch: fetch ?? globalThis.fetch,
    cache,
    userAgent: env.DATA_USER_AGENT,
    now,
  });
  registerTileRoutes(app, { tiles });

  app.decorate('warm', async () => {
    // The radar's frame list also starts building its national view (sources/tiles/source.ts).
    await Promise.allSettled([live.warm(), gfs.warm(), tiles.frames('precip-us', 42)]);
  });
  return app;
}

declare module 'fastify' {
  interface FastifyInstance {
    /** Fills upstream caches in the background after startup. */
    warm: () => Promise<void>;
  }
}
