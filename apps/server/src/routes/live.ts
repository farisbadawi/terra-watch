import { readFile } from 'node:fs/promises';
import { liveWindowSchema, type GeocodeResponse, type ReverseGeocodeResponse } from '@terra/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { townsInPath } from '../sources/geonames/path';
import { nearestPlace, seaAt, type MarineData } from '../sources/geonames/reverse';
import { buildIndex, searchPlaces, type PlacesData } from '../sources/geonames/search';
import type { LiveSources } from '../sources/live';

const PLACES_FILE = new URL('../../data/places.json', import.meta.url);
const MARINE_FILE = new URL('../../data/marine.json', import.meta.url);

/** Loads a JSON data file once, on first use, and retries after a failure. */
function lazyJson<T>(file: URL) {
  let value: Promise<T> | null = null;
  return () => {
    value ??= readFile(file, 'utf8').then((raw) => JSON.parse(raw) as T);
    value.catch(() => {
      value = null;
    });
    return value;
  };
}

/** Loads the GeoNames index once, on the first search. */
function placeIndex(data: () => Promise<PlacesData>) {
  let index: Promise<ReturnType<typeof buildIndex>> | null = null;
  return () => {
    index ??= data().then(buildIndex);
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
  const placesData = lazyJson<PlacesData>(PLACES_FILE);
  const marine = lazyJson<MarineData>(MARINE_FILE);
  const places = placeIndex(placesData);
  const reverseCache = new Map<string, ReverseGeocodeResponse>();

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
      .object({ day: z.coerce.number().int().min(1).max(3).default(1) })
      .safeParse(request.query);
    if (!q.success) return reply.code(400).send({ error: z.prettifyError(q.error) });
    return respond(
      request,
      reply,
      120,
      () => deps.live.outlook(q.data.day as 1 | 2 | 3),
      'The SPC outlook',
    );
  });

  app.get('/api/mesoscale', async (request, reply) =>
    respond(request, reply, 120, () => deps.live.mesoscale(), 'Mesoscale discussions'),
  );

  app.get('/api/geocode/reverse', async (request, reply) => {
    const q = z
      .object({
        lat: z.coerce.number().min(-90).max(90),
        lon: z.coerce.number().min(-180).max(180),
      })
      .safeParse(request.query);
    if (!q.success) return reply.code(400).send({ error: 'Expected ?lat= and ?lon= in degrees.' });
    // Rounded to about a kilometer: plenty for "310 km west of Nagasaki".
    const lat = Math.round(q.data.lat * 100) / 100;
    const lon = Math.round(q.data.lon * 100) / 100;
    const key = `${lat},${lon}`;
    try {
      let body = reverseCache.get(key);
      if (!body) {
        const [data, seas] = await Promise.all([
          placesData(),
          marine().catch(() => ({ areas: [] })),
        ]);
        body = { lat, lon, place: nearestPlace(data, lat, lon), water: seaAt(seas, lat, lon) };
        reverseCache.set(key, body);
        if (reverseCache.size > 5000) reverseCache.delete(reverseCache.keys().next().value!);
      }
      reply.header('Cache-Control', 'public, max-age=86400');
      return body;
    } catch (error) {
      request.log.error({ err: error }, 'Place index missing');
      return reply
        .code(503)
        .send({ error: 'Place lookup is not set up. Run node scripts/build-places.mjs.' });
    }
  });

  app.get('/api/path', async (request, reply) => {
    const q = z
      .object({
        lat: z.coerce.number().min(-90).max(90),
        lon: z.coerce.number().min(-180).max(180),
        toward: z.coerce.number().min(0).max(360),
        speedKt: z.coerce.number().min(0).max(150),
        minutes: z.coerce.number().int().min(5).max(180).default(60),
      })
      .safeParse(request.query);
    if (!q.success)
      return reply.code(400).send({ error: 'Expected lat, lon, toward, and speedKt.' });
    try {
      const data = await placesData();
      reply.header('Cache-Control', 'public, max-age=300');
      return { towns: townsInPath(data, { ...q.data, towardDeg: q.data.toward }) };
    } catch (error) {
      request.log.error({ err: error }, 'Place index missing');
      return reply
        .code(503)
        .send({ error: 'Place lookup is not set up. Run node scripts/build-places.mjs.' });
    }
  });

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
