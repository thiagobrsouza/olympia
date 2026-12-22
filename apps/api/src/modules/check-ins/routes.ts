// Rotas de check-ins: /api/v1/check-ins* (H15, H16). Contratos em .ohana/plano.md §4.
import {
  ACTIVITY_LEVELS,
  CHECK_IN_METRICS,
  checkInInputSchema,
  checkInPatchSchema,
  measurementsSchema,
} from '@olympia/shared';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AccessTokens } from '../../lib/security/access-token.ts';
import { requireAuth } from '../../plugins/authenticate.ts';
import { problem } from '../../plugins/errors.ts';
import { problemResponse } from '../diary/routes.ts';
import { profileResponse } from '../profile/routes.ts';
import type { CheckInResult, CheckInsService } from './service.ts';

const deltas = z.object(
  Object.fromEntries(CHECK_IN_METRICS.map((metric) => [metric, z.number().optional()])),
);
const checkInResponse = z.object({
  id: z.uuid(),
  date: z.string(),
  weightKg: z.number(),
  activityLevel: z.enum(ACTIVITY_LEVELS),
  measurements: measurementsSchema.nullable(),
  isFirst: z.boolean(),
  sincePrevious: deltas,
  sinceFirst: deltas,
});
const resultResponse = z.object({ checkIn: checkInResponse, profile: profileResponse });
const idParams = z.object({ id: z.uuid({ error: 'Check-in não encontrado.' }) });

const NOT_FOUND = 'Check-in não encontrado.';
const NO_PROFILE = 'Preencha seus dados antes do check-in.';
const FIRST = 'O primeiro check-in não pode ser excluído; você pode editá-lo.';

interface Deps {
  checkIns: CheckInsService;
  accessTokens: AccessTokens;
}

export function checkInsRoutes({ checkIns, accessTokens }: Deps) {
  return async function plugin(fastify: FastifyInstance) {
    const app = fastify.withTypeProvider<ZodTypeProvider>();
    const authenticate = requireAuth(accessTokens);
    const security = [{ bearerAuth: [] }];
    const fail = (reply: FastifyReply, status: number, detail: string, code?: string) =>
      reply
        .code(status)
        .type('application/problem+json')
        .send(problem(status, detail, code ? { code } : {}));
    const respond = (reply: FastifyReply, result: CheckInResult, ok = 200) => {
      if (result.status === 'ok') {
        return reply.code(ok).send({ checkIn: result.checkIn, profile: result.profile });
      }
      if (result.status === 'not_found') return fail(reply, 404, NOT_FOUND);
      if (result.status === 'no_profile') return fail(reply, 409, NO_PROFILE, 'profile_required');
      return fail(reply, 409, FIRST, 'first_check_in');
    };

    app.get(
      '/check-ins',
      {
        onRequest: authenticate,
        schema: {
          tags: ['check-ins'],
          summary: 'Check-ins, do mais recente, com variações (anterior e primeiro).',
          security,
          response: { 200: z.array(checkInResponse) },
        },
      },
      async (request) => checkIns.list(request.userId),
    );

    app.get(
      '/check-ins/:id',
      {
        onRequest: authenticate,
        schema: {
          tags: ['check-ins'],
          summary: 'Um check-in.',
          security,
          params: idParams,
          response: { 200: checkInResponse, 404: problemResponse },
        },
      },
      async (request, reply) =>
        (await checkIns.get(request.userId, request.params.id)) ?? fail(reply, 404, NOT_FOUND),
    );

    app.post(
      '/check-ins',
      {
        onRequest: authenticate,
        schema: {
          tags: ['check-ins'],
          summary: 'Registra um check-in e recalcula as metas automáticas (H16).',
          security,
          body: checkInInputSchema,
          response: { 201: resultResponse, 400: problemResponse, 409: problemResponse },
        },
      },
      async (request, reply) =>
        respond(reply, await checkIns.create(request.userId, request.body), 201),
    );

    app.patch(
      '/check-ins/:id',
      {
        onRequest: authenticate,
        schema: {
          tags: ['check-ins'],
          summary: 'Corrige um check-in; o histórico e as metas são recalculados.',
          security,
          params: idParams,
          body: checkInPatchSchema,
          response: { 200: resultResponse, 400: problemResponse, 404: problemResponse },
        },
      },
      async (request, reply) =>
        respond(reply, await checkIns.update(request.userId, request.params.id, request.body)),
    );

    app.delete(
      '/check-ins/:id',
      {
        onRequest: authenticate,
        schema: {
          tags: ['check-ins'],
          summary: 'Exclui um check-in (o primeiro não pode).',
          security,
          params: idParams,
          response: { 204: z.null(), 404: problemResponse, 409: problemResponse },
        },
      },
      async (request, reply) => {
        const result = await checkIns.remove(request.userId, request.params.id);
        return result.status === 'ok' ? reply.code(204).send(null) : respond(reply, result);
      },
    );
  };
}
