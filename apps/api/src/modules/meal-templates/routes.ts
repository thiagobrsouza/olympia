// Rotas de refeições padrão: /api/v1/meal-templates (H10).
import { FOOD_UNITS, logMealTemplateSchema, mealTemplateInputSchema } from '@olympia/shared';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AccessTokens } from '../../lib/security/access-token.ts';
import { requireAuth } from '../../plugins/authenticate.ts';
import { problem } from '../../plugins/errors.ts';
import { foodLogResponse, problemResponse } from '../diary/routes.ts';
import type { MealTemplatesService } from './service.ts';

const nutrients = z.object({
  kcal: z.number(),
  proteinG: z.number(),
  carbsG: z.number(),
  fatG: z.number(),
  fiberG: z.number().nullable(),
});
const templateResponse = z.object({
  id: z.uuid(),
  name: z.string(),
  items: z.array(
    z.object({
      id: z.uuid(),
      foodId: z.uuid().nullable(),
      foodName: z.string(),
      quantity: z.number(),
      unit: z.enum(FOOD_UNITS).nullable(),
      removed: z.boolean(),
      nutrients: nutrients.nullable(),
    }),
  ),
  totals: nutrients,
  needsReview: z.boolean(),
});
const idParams = z.object({ id: z.uuid({ error: 'Refeição não encontrada.' }) });

const NOT_FOUND = 'Refeição não encontrada.';
const FOOD_NOT_FOUND = 'Um dos alimentos não foi encontrado. Escolha de novo.';
const FOOD_REMOVED = 'Esta refeição tem um alimento removido. Revise antes de registrar.';
const IDS_MISMATCH = 'A refeição mudou. Abra de novo e tente outra vez.';

interface Deps {
  mealTemplates: MealTemplatesService;
  accessTokens: AccessTokens;
}

export function mealTemplatesRoutes({ mealTemplates, accessTokens }: Deps) {
  return async function plugin(fastify: FastifyInstance) {
    const app = fastify.withTypeProvider<ZodTypeProvider>();
    const authenticate = requireAuth(accessTokens);
    const security = [{ bearerAuth: [] }];
    const tags = ['meal-templates'];
    const fail = (reply: FastifyReply, status: number, detail: string, code?: string) =>
      reply
        .code(status)
        .type('application/problem+json')
        .send(problem(status, detail, code ? { code } : {}));

    app.get(
      '/meal-templates',
      {
        onRequest: authenticate,
        schema: {
          tags,
          summary: 'Minhas refeições padrão com totais.',
          security,
          response: { 200: z.array(templateResponse) },
        },
      },
      async (request) => mealTemplates.list(request.userId),
    );

    app.post(
      '/meal-templates',
      {
        onRequest: authenticate,
        schema: {
          tags,
          summary: 'Cria uma refeição padrão (mín. 1 alimento).',
          security,
          body: mealTemplateInputSchema,
          response: { 201: templateResponse, 400: problemResponse },
        },
      },
      async (request, reply) => {
        const result = await mealTemplates.create(request.userId, request.body);
        if (result === 'food_not_found') return fail(reply, 400, FOOD_NOT_FOUND, 'food_not_found');
        return reply.code(201).send(result);
      },
    );

    app.get(
      '/meal-templates/:id',
      {
        onRequest: authenticate,
        schema: {
          tags,
          summary: 'Uma refeição padrão.',
          security,
          params: idParams,
          response: { 200: templateResponse, 404: problemResponse },
        },
      },
      async (request, reply) =>
        (await mealTemplates.get(request.userId, request.params.id)) ?? fail(reply, 404, NOT_FOUND),
    );

    app.put(
      '/meal-templates/:id',
      {
        onRequest: authenticate,
        schema: {
          tags,
          summary: 'Substitui nome e itens de uma refeição padrão.',
          security,
          params: idParams,
          body: mealTemplateInputSchema,
          response: { 200: templateResponse, 400: problemResponse, 404: problemResponse },
        },
      },
      async (request, reply) => {
        const result = await mealTemplates.update(request.userId, request.params.id, request.body);
        if (result === 'not_found') return fail(reply, 404, NOT_FOUND);
        if (result === 'food_not_found') return fail(reply, 400, FOOD_NOT_FOUND, 'food_not_found');
        return result;
      },
    );

    app.delete(
      '/meal-templates/:id',
      {
        onRequest: authenticate,
        schema: {
          tags,
          summary: 'Exclui uma refeição padrão (o que já foi registrado continua).',
          security,
          params: idParams,
          response: { 204: z.null(), 404: problemResponse },
        },
      },
      async (request, reply) =>
        (await mealTemplates.remove(request.userId, request.params.id))
          ? reply.code(204).send(null)
          : fail(reply, 404, NOT_FOUND),
    );

    app.post(
      '/meal-templates/:id/log',
      {
        onRequest: authenticate,
        schema: {
          tags,
          summary: 'Registra todos os itens da refeição de uma vez (H10).',
          security,
          params: idParams,
          body: logMealTemplateSchema,
          response: {
            201: z.object({ foodLogs: z.array(foodLogResponse) }),
            400: problemResponse,
            404: problemResponse,
            409: problemResponse,
          },
        },
      },
      async (request, reply) => {
        const result = await mealTemplates.log(request.userId, request.params.id, request.body);
        if (result.status === 'not_found') return fail(reply, 404, NOT_FOUND);
        if (result.status === 'food_removed') return fail(reply, 409, FOOD_REMOVED, 'food_removed');
        if (result.status === 'ids_mismatch') return fail(reply, 409, IDS_MISMATCH, 'ids_mismatch');
        return reply.code(201).send({ foodLogs: result.foodLogs });
      },
    );
  };
}
