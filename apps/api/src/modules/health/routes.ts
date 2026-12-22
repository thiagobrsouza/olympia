import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { Database } from '../../db/client.ts';

const healthResponse = z.object({
  status: z.enum(['ok', 'error']),
  db: z.enum(['ok', 'error']),
});

/** GET /health: usado pelo healthcheck do Docker e pelo app (tela "olá mundo"). */
export const healthRoutes =
  (database: Database): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      '/health',
      {
        config: { rateLimit: false },
        schema: {
          tags: ['saúde'],
          summary: 'Verifica se a API e o banco estão no ar',
          response: { 200: healthResponse, 503: healthResponse },
        },
      },
      async (_request, reply) => {
        const dbOk = await database.ping();
        return reply
          .code(dbOk ? 200 : 503)
          .send({ status: dbOk ? 'ok' : 'error', db: dbOk ? 'ok' : 'error' });
      },
    );
  };
