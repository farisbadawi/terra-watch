import { readFile } from 'node:fs/promises';
import { liveWindowSchema, type GeocodeResponse } from '@terra/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { buildIndex, searchPlaces, type PlacesData } from '../sources/geonames/search';
import type { LiveSources } from '../sources/live';

const PLACES_FILE = new URL('../../data/places.json', import.meta.url);

/** Loads the GeoNames index once, on the first search. */
function placeIndex() {
  let index: Promise<ReturnType<typeof buildIndex>> | null = null;
  return () => {
    index ??= readFile(PLACES_FILE, 'utf8').then((raw) =>
      buildIndex(JSON.parse(raw) as PlacesData),
    );
    index.catch(() => {
      index = null;
    });
    return index;
  };
}

async function respond<T>(
  request: FastifyRequest,
  reply: FastifyReply,
  cacheSeconds: number,
  load: () => Promise<T>,
  what: string,
) {
  try {
    const body = await load();
    reply.header('Cache-Control', `public, max-age=${cacheSeconds}`);
    return body;
  } catch (error) {
    request.log.warn({ err: error }, `${what} unavailable`);
    return reply.code(502).send({ error: `${what} is temporarily unavailable.` });
  }
}

export function registerLiveRoutes(app: FastifyInstance, deps: { live: LiveSources }) {
  const places = placeIndex();

  app.get('/api/events/live', async (request, reply) => {
    const q = z.object({ window: liveWindowSchema.default('week') }).safeParse(request.query);
    if (!q.success) return reply.code(400).send({ error: z.prettifyError(q.error) });
    return respond(request, reply, 30, () => deps.live.live(q.data.window), 'Live hazard data');
  });

  app.get('/api/fires', async (request, reply) => {
    const q = z
      .object({
        cell: z.coerce.number().min(0).max(5).optional(),
        bbox: z
          .string()
          .regex(/^-?[\d.]+,-?[\d.]+,-?[\d.]+,-?[\d.]+$/)
          .transform((v) => v.split(',').map(Number) as [number, number, number, number])
          .optional(),
      })
      .safeParse(request.query);
    if (!q.success)
      return reply.code(400).send({ error: 'Use cell=<degrees> or bbox=west,south,east,north.' });
    return respond(
      request,
      reply,
      300,
      () =>
        deps.live.fires({
          ...(q.data.cell != null ? { cellDeg: q.data.cell } : {}),
          ...(q.data.bbox ? { bbox: q.data.bbox } : {}),
        }),
      'Fire data',
    );
  });

  app.get('/api/outlooks/spc', async (request, reply) => {
    const q = z
      .object({ day: z.coerce.number().int().min(1).max(2).default(1) })
      .safeParse(request.query);
    if (!q.success) return reply.code(400).send({ error: z.prettifyError(q.error) });
    return respond(
      request,
      reply,
      120,
      () => deps.live.outlook(q.data.day as 1 | 2),
      'The SPC outlook',
    );
  });

  app.get('/api/mesoscale', async (request, reply) =>
    respond(request, reply, 120, () => deps.live.mesoscale(), 'Mesoscale discussions'),
  );

  app.get('/api/geocode', async (request, reply) => {
    const q = z.object({ q: z.string().trim().min(1).max(80) }).safeParse(request.query);
    if (!q.success) return reply.code(400).send({ error: 'Add a place name to search for.' });
    try {
      const index = await places();
      const body: GeocodeResponse = { query: q.data.q, places: searchPlaces(index, q.data.q) };
      reply.header('Cache-Control', 'public, max-age=86400');
      return body;
    } catch (error) {
      request.log.error({ err: error }, 'Place index missing');
      return reply
        .code(503)
        .send({ error: 'Place search is not set up. Run node scripts/build-places.mjs.' });
    }
  });
}
