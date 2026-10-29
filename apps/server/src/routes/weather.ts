import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createGfsPoint } from '../sources/gfs/point';
import type { GfsSource } from '../sources/gfs/source';

const hourQuery = z.object({
  hour: z
    .string()
    .regex(/^\d{1,2}$/)
    .transform(Number)
    .pipe(z.number().int().min(0).max(48).multipleOf(3)),
});

const pointQuery = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
});

export function registerWeatherRoutes(app: FastifyInstance, deps: { gfs: GfsSource }) {
  const gfsPoint = createGfsPoint(deps.gfs);

  app.get('/api/weather/gfs/meta', async (request, reply) => {
    try {
      const body = await deps.gfs.meta();
      reply.header('Cache-Control', 'public, max-age=60');
      return body;
    } catch (error) {
      request.log.warn({ err: error }, 'GFS run lookup failed');
      return reply
        .code(502)
        .send({ error: 'Weather model data is temporarily unavailable.', source: 'gfs' });
    }
  });

  /** Decoded GFS fields for one forecast hour; see sources/gfs/payload.ts for the binary format. */
  app.get('/api/weather/gfs', async (request, reply) => {
    const q = hourQuery.safeParse(request.query);
    if (!q.success) return reply.code(400).send({ error: 'Use hour=<0 to 48, a multiple of 3>.' });
    try {
      const payload = await deps.gfs.hour(q.data.hour);
      // A new run replaces every hour about every 6 hours; the header names the run it came from.
      reply.header('Cache-Control', 'public, max-age=300').type('application/octet-stream');
      return reply.send(Buffer.from(payload.buffer, payload.byteOffset, payload.byteLength));
    } catch (error) {
      request.log.warn({ err: error, hour: q.data.hour }, 'GFS hour unavailable');
      return reply
        .code(502)
        .send({ error: 'Weather model data is temporarily unavailable.', source: 'gfs' });
    }
  });

  /** The next 48 hours of GFS at a point, interpolated from the cached hours. */
  app.get('/api/weather/gfs/point', async (request, reply) => {
    const q = pointQuery.safeParse(request.query);
    if (!q.success) return reply.code(400).send({ error: 'Expected ?lat= and ?lon= in degrees.' });
    // About a kilometer: the grid is 1 degree, so finer than this changes nothing.
    const lat = Math.round(q.data.lat * 100) / 100;
    const lon = Math.round(q.data.lon * 100) / 100;
    try {
      const body = await gfsPoint(lat, lon);
      reply.header('Cache-Control', 'public, max-age=300');
      return body;
    } catch (error) {
      request.log.warn({ err: error, lat, lon }, 'GFS point unavailable');
      return reply
        .code(502)
        .send({ error: 'Weather model data is temporarily unavailable.', source: 'gfs' });
    }
  });
}
