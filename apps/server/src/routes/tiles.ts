import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { TILE_LAYERS } from '../sources/tiles/catalog';
import { TileError, type TileSource } from '../sources/tiles/source';

const tileParams = z.object({
  layer: z.string().max(40),
  // A date, an ISO time, an IEM offset or scan stamp, or two scan times joined by "~"
  // (reflectivity and precipitation type), the second possibly "none".
  key: z
    .string()
    .regex(
      /^(\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?Z)?|m\d{2}m|\d{12}|\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?Z~(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?Z|none))$/,
    ),
  z: z.coerce.number().int().min(0).max(20),
  x: z.coerce.number().int().min(0),
  y: z.coerce.number().int().min(0),
});

/** Weather tiles and their frame lists, proxied and cached for the map view. */
export function registerTileRoutes(app: FastifyInstance, deps: { tiles: TileSource }) {
  app.get('/api/weather/layers', async () =>
    Object.values(TILE_LAYERS).map((l) => ({ id: l.id, kind: l.kind, maxZoom: l.maxZoom })),
  );

  app.get('/api/radar/sites', async (request, reply) => {
    try {
      const sites = await deps.tiles.radarSites();
      reply.header('Cache-Control', 'public, max-age=3600');
      return { sites };
    } catch (error) {
      request.log.warn({ err: error }, 'radar sites unavailable');
      return reply.code(502).send({ error: 'The radar list is temporarily unavailable.' });
    }
  });

  app.get('/api/weather/frames', async (request, reply) => {
    const q = z
      .object({
        layer: z.string().max(40),
        count: z.coerce.number().int().min(1).max(48).default(12),
      })
      .safeParse(request.query);
    if (!q.success)
      return reply.code(400).send({ error: 'Expected ?layer= and an optional count up to 48.' });
    try {
      const frames = await deps.tiles.frames(q.data.layer, q.data.count);
      reply.header('Cache-Control', 'public, max-age=60');
      return { layer: q.data.layer, frames };
    } catch (error) {
      if (error instanceof TileError)
        return reply.code(error.status).send({ error: error.message });
      request.log.warn({ err: error }, 'weather frames unavailable');
      return reply.code(502).send({ error: 'Frames are temporarily unavailable.' });
    }
  });

  app.get('/api/tiles/:layer/:key/:z/:x/:y.png', async (request, reply) => {
    const p = tileParams.safeParse(request.params);
    if (!p.success) return reply.code(400).send({ error: 'Invalid tile request.' });
    try {
      const { body, type, ttl } = await deps.tiles.tile(
        p.data.layer,
        p.data.key,
        p.data.z,
        p.data.x,
        p.data.y,
      );
      reply.header('Content-Type', type).header('Cache-Control', `public, max-age=${ttl}`);
      return reply.send(body);
    } catch (error) {
      if (error instanceof TileError)
        return reply.code(error.status).send({ error: error.message });
      request.log.warn({ err: error }, 'tile unavailable');
      return reply.code(502).send({ error: 'Tile unavailable.' });
    }
  });
}
