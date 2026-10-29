import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { StormCheck } from '../sources/stormcheck/check';

const query = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
});

export function registerStormCheckRoutes(app: FastifyInstance, deps: { check: StormCheck }) {
  /** What the official products say about one place: SPC outlooks, NWS alerts, nearby storms. */
  app.get('/api/stormcheck', async (request, reply) => {
    const q = query.safeParse(request.query);
    if (!q.success) return reply.code(400).send({ error: 'Expected ?lat= and ?lon= in degrees.' });
    // About 100 m: the NWS decides which warnings cover a point, so keep it close to the real one.
    const lat = Math.round(q.data.lat * 1000) / 1000;
    const lon = Math.round(q.data.lon * 1000) / 1000;
    try {
      const body = await deps.check(lat, lon);
      reply.header('Cache-Control', 'public, max-age=30');
      return body;
    } catch (error) {
      request.log.warn({ err: error, lat, lon }, 'Storm check failed');
      return reply.code(502).send({ error: 'The storm check is temporarily unavailable.' });
    }
  });
}
