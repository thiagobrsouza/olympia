// Rotas do diário: /api/v1/food-logs, /water-logs e /dashboard (H09, H11, H12).
import {
  diaryDateSchema,
  FOOD_UNITS,
  foodLogInputSchema,
  MEALS,
  todayInSaoPaulo,
  waterLogInputSchema,
} from '@olympia/shared';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AccessTokens } from '../../lib/security/access-token.ts';
import { requireAuth } from '../../plugins/authenticate.ts';
import { problem } from '../../plugins/errors.ts';
import { workoutResponse } from '../training/schemas.ts';
import type { DiaryService, PutResult } from './service.ts';

export const problemResponse = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number(),
  detail: z.string().optional(),
  code: z.string().optional(),
  errors: z.array(z.object({ field: z.string(), message: z.string() })).optional(),
});

export const foodLogResponse = z.object({
  id: z.uuid(),
  date: z.string(),
  meal: z.enum(MEALS),
  foodId: z.uuid().nullable(),
  foodName: z.string(),
  unit: z.enum(FOOD_UNITS),
  quantity: z.number(),
  kcal: z.number(),
  proteinG: z.number(),
  carbsG: z.number(),
  fatG: z.number(),
  fiberG: z.number().nullable(),
});
const waterLogResponse = z.object({
  id: z.uuid(),
  date: z.string(),
  amountMl: z.number(),
  createdAt: z.string(),
});
const targetsResponse = z
  .object({
    kcal: z.number(),
    proteinG: z.number(),
    carbsG: z.number(),
    fatG: z.number(),
    waterMl: z.number(),
  })
  .nullable();
const dashboardResponse = z.object({
  date: z.string(),
  targets: targetsResponse,
  consumed: z.object({
    kcal: z.number(),
    proteinG: z.number(),
    carbsG: z.number(),
    fatG: z.number(),
  }),
  burnedKcal: z.number(),
  balanceKcal: z.number().nullable(),
  water: z.object({
    totalMl: z.number(),
    targetMl: z.number().nullable(),
    items: z.array(waterLogResponse),
  }),
  meals: z.object(
    Object.fromEntries(MEALS.map((meal) => [meal, z.array(foodLogResponse)])) as {
      [K in (typeof MEALS)[number]]: z.ZodArray<typeof foodLogResponse>;
    },
  ),
  workouts: z.array(workoutResponse),
  checkInDue: z.boolean(),
});

const dateQuery = z.object({ date: diaryDateSchema.optional() });
const idParams = z.object({ id: z.uuid({ error: 'Registro não encontrado.' }) });
const NOT_FOUND = 'Registro não encontrado.';
const FOOD_NOT_FOUND = 'Alimento não encontrado.';

interface Deps {
  diary: DiaryService;
  accessTokens: AccessTokens;
}

export function diaryRoutes({ diary, accessTokens }: Deps) {
  return async function plugin(fastify: FastifyInstance) {
    const app = fastify.withTypeProvider<ZodTypeProvider>();
    const authenticate = requireAuth(accessTokens);
    const security = [{ bearerAuth: [] }];
    const fail = (reply: FastifyReply, status: number, detail: string, code?: string) =>
      reply
        .code(status)
        .type('application/problem+json')
        .send(problem(status, detail, code ? { code } : {}));
    const sendPut = <T>(reply: FastifyReply, result: PutResult<T>) =>
      result.status === 'not_found'
        ? fail(reply, 404, NOT_FOUND)
        : reply.code(result.status === 'created' ? 201 : 200).send(result.value);
    const day = (date: string | undefined) => date ?? todayInSaoPaulo();

    app.get(
      '/food-logs',
      {
        onRequest: authenticate,
        schema: {
          tags: ['diary'],
          summary: 'Consumo do dia (padrão: hoje em São Paulo).',
          security,
          querystring: dateQuery,
          response: { 200: z.array(foodLogResponse), 400: problemResponse },
        },
      },
      async (request) => diary.foodLogsOf(request.userId, day(request.query.date)),
    );

    app.put(
      '/food-logs/:id',
      {
        onRequest: authenticate,
        schema: {
          tags: ['diary'],
          summary: 'Registra ou atualiza um consumo pelo ID do app (idempotente, H09).',
          security,
          params: idParams,
          body: foodLogInputSchema,
          response: {
            200: foodLogResponse,
            201: foodLogResponse,
            400: problemResponse,
            404: problemResponse,
          },
        },
      },
      async (request, reply) => {
        const result = await diary.putFoodLog(request.userId, request.params.id, request.body);
        if (result === 'food_not_found') return fail(reply, 404, FOOD_NOT_FOUND, 'food_not_found');
        return sendPut(reply, result);
      },
    );

    app.delete(
      '/food-logs/:id',
      {
        onRequest: authenticate,
        schema: {
          tags: ['diary'],
          summary: 'Exclui um consumo.',
          security,
          params: idParams,
          response: { 204: z.null(), 404: problemResponse },
        },
      },
      async (request, reply) =>
        (await diary.deleteFoodLog(request.userId, request.params.id))
          ? reply.code(204).send(null)
          : fail(reply, 404, NOT_FOUND),
    );

    app.get(
      '/water-logs',
      {
        onRequest: authenticate,
        schema: {
          tags: ['diary'],
          summary: 'Água do dia com o total (H11).',
          security,
          querystring: dateQuery,
          response: {
            200: z.object({ items: z.array(waterLogResponse), totalMl: z.number() }),
            400: problemResponse,
          },
        },
      },
      async (request) => diary.waterLogsOf(request.userId, day(request.query.date)),
    );

    app.put(
      '/water-logs/:id',
      {
        onRequest: authenticate,
        schema: {
          tags: ['diary'],
          summary: 'Registra ou atualiza água pelo ID do app (idempotente, H11).',
          security,
          params: idParams,
          body: waterLogInputSchema,
          response: {
            200: waterLogResponse,
            201: waterLogResponse,
            400: problemResponse,
            404: problemResponse,
          },
        },
      },
      async (request, reply) =>
        sendPut(reply, await diary.putWaterLog(request.userId, request.params.id, request.body)),
    );

    app.delete(
      '/water-logs/:id',
      {
        onRequest: authenticate,
        schema: {
          tags: ['diary'],
          summary: 'Exclui um registro de água (desfazer, H11).',
          security,
          params: idParams,
          response: { 204: z.null(), 404: problemResponse },
        },
      },
      async (request, reply) =>
        (await diary.deleteWaterLog(request.userId, request.params.id))
          ? reply.code(204).send(null)
          : fail(reply, 404, NOT_FOUND),
    );

    app.get(
      '/dashboard',
      {
        onRequest: authenticate,
        schema: {
          tags: ['diary'],
          summary: 'Painel do dia: metas, consumido, saldo, água e refeições (H12).',
          security,
          querystring: dateQuery,
          response: { 200: dashboardResponse, 400: problemResponse },
        },
      },
      async (request) => diary.dashboard(request.userId, day(request.query.date)),
    );
  };
}
