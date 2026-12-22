// Rotas de alimentos: /api/v1/foods* (H07, H08). Contratos em .ohana/plano.md §4.
import {
  FOOD_CATEGORIES,
  FOOD_SCOPES,
  FOOD_UNITS,
  foodInputSchema,
  foodPatchSchema,
} from '@olympia/shared';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AccessTokens } from '../../lib/security/access-token.ts';
import { requireAuth } from '../../plugins/authenticate.ts';
import { problem } from '../../plugins/errors.ts';
import type { FoodsService, WriteResult } from './service.ts';

const foodResponse = z.object({
  id: z.uuid(),
  name: z.string(),
  category: z.enum(FOOD_CATEGORIES).nullable(),
  source: z.enum(['taco', 'user']),
  sourceCode: z.string().nullable(),
  mine: z.boolean(),
  unit: z.enum(FOOD_UNITS),
  servingSize: z.number(),
  kcal100: z.number(),
  protein100: z.number(),
  carbs100: z.number(),
  fat100: z.number(),
  fiber100: z.number().nullable(),
});
const listResponse = z.object({
  items: z.array(foodResponse),
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
});
const problemResponse = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number(),
  detail: z.string().optional(),
  code: z.string().optional(),
  errors: z.array(z.object({ field: z.string(), message: z.string() })).optional(),
});
const listQuery = z.object({
  q: z.string().max(100, { error: 'Use até 100 caracteres.' }).optional(),
  category: z.enum(FOOD_CATEGORIES, { error: 'Categoria inválida.' }).optional(),
  scope: z.enum(FOOD_SCOPES, { error: 'Escopo inválido.' }).default('all'),
  page: z.coerce.number().int().min(1, { error: 'Página inválida.' }).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1, { error: 'Use de 1 a 100 itens por página.' })
    .max(100, { error: 'Use de 1 a 100 itens por página.' })
    .default(20),
});
const idParams = z.object({ id: z.uuid({ error: 'Alimento não encontrado.' }) });

const NOT_FOUND = 'Alimento não encontrado.';
const OFFICIAL = 'Alimentos oficiais da TACO não podem ser alterados.';
const MISMATCH =
  'As calorias dos macros passam bastante das calorias informadas. Confira o rótulo ou confirme.';

interface Deps {
  foods: FoodsService;
  accessTokens: AccessTokens;
}

export function foodsRoutes({ foods, accessTokens }: Deps) {
  return async function plugin(fastify: FastifyInstance) {
    const app = fastify.withTypeProvider<ZodTypeProvider>();
    const authenticate = requireAuth(accessTokens);
    const fail = (reply: FastifyReply, status: number, detail: string, code?: string) =>
      reply
        .code(status)
        .type('application/problem+json')
        .send(problem(status, detail, code ? { code } : {}));
    const sendWrite = (reply: FastifyReply, result: WriteResult | 'macro_mismatch') => {
      if (result === 'not_found') return fail(reply, 404, NOT_FOUND);
      if (result === 'official') return fail(reply, 403, OFFICIAL, 'official_food');
      if (result === 'macro_mismatch') return fail(reply, 422, MISMATCH, 'macro_mismatch');
      return result;
    };
    const security = [{ bearerAuth: [] }];

    app.get(
      '/foods',
      {
        onRequest: authenticate,
        schema: {
          tags: ['foods'],
          summary: 'Busca alimentos oficiais e próprios (H07, H08).',
          security,
          querystring: listQuery,
          response: { 200: listResponse, 400: problemResponse },
        },
      },
      async (request) => foods.search(request.userId, request.query),
    );

    app.get(
      '/foods/:id',
      {
        onRequest: authenticate,
        schema: {
          tags: ['foods'],
          summary: 'Detalhe do alimento com a fonte (H07).',
          security,
          params: idParams,
          response: { 200: foodResponse, 404: problemResponse },
        },
      },
      async (request, reply) =>
        (await foods.get(request.userId, request.params.id)) ?? fail(reply, 404, NOT_FOUND),
    );

    app.post(
      '/foods',
      {
        onRequest: authenticate,
        schema: {
          tags: ['foods'],
          summary: 'Cadastra um alimento próprio (H08).',
          security,
          body: foodInputSchema,
          response: { 201: foodResponse, 400: problemResponse, 422: problemResponse },
        },
      },
      async (request, reply) => {
        const result = await foods.create(request.userId, request.body);
        if (result === 'macro_mismatch') return fail(reply, 422, MISMATCH, 'macro_mismatch');
        return reply.code(201).send(result);
      },
    );

    app.patch(
      '/foods/:id',
      {
        onRequest: authenticate,
        schema: {
          tags: ['foods'],
          summary: 'Altera um alimento próprio (oficiais: 403).',
          security,
          params: idParams,
          body: foodPatchSchema,
          response: {
            200: foodResponse,
            400: problemResponse,
            403: problemResponse,
            404: problemResponse,
            422: problemResponse,
          },
        },
      },
      async (request, reply) =>
        sendWrite(reply, await foods.update(request.userId, request.params.id, request.body)),
    );

    app.delete(
      '/foods/:id',
      {
        onRequest: authenticate,
        schema: {
          tags: ['foods'],
          summary: 'Exclui um alimento próprio (oficiais: 403).',
          security,
          params: idParams,
          response: { 204: z.null(), 403: problemResponse, 404: problemResponse },
        },
      },
      async (request, reply) => {
        const result = await foods.remove(request.userId, request.params.id);
        if (result === 'not_found') return fail(reply, 404, NOT_FOUND);
        if (result === 'official') return fail(reply, 403, OFFICIAL, 'official_food');
        return reply.code(204).send(null);
      },
    );
  };
}
