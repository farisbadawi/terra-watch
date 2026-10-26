import type { StatusResponse } from '@terra/shared';
import type { FastifyInstance } from 'fastify';
import type { SourceHealthRegistry } from '../lib/health';

export function registerStatusRoutes(app: FastifyInstance, deps: { health: SourceHealthRegistry }) {
  app.get('/api/status', async (_request, reply) => {
    const body: StatusResponse = {
      sources: deps.health.all(),
      checkedAt: new Date().toISOString(),
    };
    reply.header('Cache-Control', 'no-store');
    return body;
  });

  app.get('/api/health', async () => ({ ok: true }));
}
