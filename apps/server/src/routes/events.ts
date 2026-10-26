import { liveWindowSchema, type EventDetailResponse, type EventsResponse } from '@terra/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { UsgsSource } from '../sources/usgs/source';
import { UpstreamError } from '../lib/http';

const listQuery = z.object({
  hazard: z.literal('earthquake').default('earthquake'),
  window: liveWindowSchema.default('week'),
  minMagnitude: z.coerce.number().min(-2).max(10).optional(),
});

const detailParams = z.object({
  id: z.string().regex(/^usgs:[A-Za-z0-9_-]{2,40}$/, 'Expected an id like usgs:us7000abcd'),
});

export function registerEventRoutes(app: FastifyInstance, deps: { usgs: UsgsSource }) {
  app.get('/api/events', async (request, reply) => {
    const query = listQuery.safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: z.prettifyError(query.error) });
    const { window, minMagnitude } = query.data;

    try {
      const result = await deps.usgs.feed(window, minMagnitude ?? null);
      const body: EventsResponse = {
        events: result.events,
        meta: {
          source: 'usgs',
          fetchedAt: result.fetchedAt.toISOString(),
          stale: result.stale,
          count: result.events.length,
          window,
          minMagnitude: minMagnitude ?? null,
        },
      };
      reply.header('Cache-Control', 'public, max-age=30');
      return body;
    } catch (error) {
      request.log.warn({ err: error }, 'USGS feed unavailable');
      return reply
        .code(502)
        .send({ error: 'Earthquake data is temporarily unavailable.', source: 'usgs' });
    }
  });

  app.get('/api/events/:id', async (request, reply) => {
    const params = detailParams.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: z.prettifyError(params.error) });
    const sourceEventId = params.data.id.slice('usgs:'.length);

    try {
      const { event, extras, fetchedAt } = await deps.usgs.detail(sourceEventId);
      const body: EventDetailResponse = { event, extras, fetchedAt: fetchedAt.toISOString() };
      reply.header('Cache-Control', 'public, max-age=60');
      return body;
    } catch (error) {
      if (error instanceof UpstreamError && error.status === 404) {
        return reply
          .code(404)
          .send({ error: 'Event not found. It may have been deleted by the source.' });
      }
      request.log.warn({ err: error }, 'USGS detail unavailable');
      return reply
        .code(502)
        .send({ error: 'Event details are temporarily unavailable.', source: 'usgs' });
    }
  });
}
