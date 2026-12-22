// Rotas de exercícios e treinos: /api/v1/exercises* e /workouts* (H13, H14).
import {
  EXERCISE_SUGGESTIONS,
  EXERCISE_TYPES,
  exerciseInputSchema,
  exercisePatchSchema,
  shiftDate,
  todayInSaoPaulo,
  workoutInputSchema,
  workoutRangeSchema,
} from '@olympia/shared';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AccessTokens } from '../../lib/security/access-token.ts';
import { requireAuth } from '../../plugins/authenticate.ts';
import { problem } from '../../plugins/errors.ts';
import { problemResponse } from '../diary/routes.ts';
import { exerciseResponse, setResponse, workoutResponse } from './schemas.ts';
import type { TrainingService } from './service.ts';

const exerciseIdParams = z.object({ id: z.uuid({ error: 'Exercício não encontrado.' }) });
const workoutIdParams = z.object({ id: z.uuid({ error: 'Treino não encontrado.' }) });

const EXERCISE_NOT_FOUND = 'Exercício não encontrado.';
const WORKOUT_NOT_FOUND = 'Treino não encontrado.';
const WEIGHT_REQUIRED = 'Registre seu peso no Perfil para calcular o gasto do treino.';
/** Sem período informado, a lista traz os últimos 30 dias. */
const DEFAULT_RANGE_DAYS = 30;

interface Deps {
  training: TrainingService;
  accessTokens: AccessTokens;
}

export function trainingRoutes({ training, accessTokens }: Deps) {
  return async function plugin(fastify: FastifyInstance) {
    const app = fastify.withTypeProvider<ZodTypeProvider>();
    const authenticate = requireAuth(accessTokens);
    const security = [{ bearerAuth: [] }];
    const fail = (reply: FastifyReply, status: number, detail: string, code?: string) =>
      reply
        .code(status)
        .type('application/problem+json')
        .send(problem(status, detail, code ? { code } : {}));

    app.get(
      '/exercises',
      {
        onRequest: authenticate,
        schema: {
          tags: ['training'],
          summary: 'Meus exercícios.',
          security,
          response: { 200: z.array(exerciseResponse) },
        },
      },
      async (request) => training.listExercises(request.userId),
    );

    app.get(
      '/exercises/suggestions',
      {
        onRequest: authenticate,
        schema: {
          tags: ['training'],
          summary: 'Sugestões fixas com MET do Compendium 2024 (H13, ADR-034).',
          security,
          response: {
            200: z.array(
              z.object({
                name: z.string(),
                type: z.enum(EXERCISE_TYPES),
                met: z.number(),
                compendiumCode: z.string(),
              }),
            ),
          },
        },
      },
      async () => [...EXERCISE_SUGGESTIONS],
    );

    app.post(
      '/exercises',
      {
        onRequest: authenticate,
        schema: {
          tags: ['training'],
          summary: 'Cadastra um exercício (H13).',
          security,
          body: exerciseInputSchema,
          response: { 201: exerciseResponse, 400: problemResponse },
        },
      },
      async (request, reply) =>
        reply.code(201).send(await training.createExercise(request.userId, request.body)),
    );

    app.get(
      '/exercises/:id',
      {
        onRequest: authenticate,
        schema: {
          tags: ['training'],
          summary: 'Um exercício.',
          security,
          params: exerciseIdParams,
          response: { 200: exerciseResponse, 404: problemResponse },
        },
      },
      async (request, reply) =>
        (await training.getExercise(request.userId, request.params.id)) ??
        fail(reply, 404, EXERCISE_NOT_FOUND),
    );

    app.patch(
      '/exercises/:id',
      {
        onRequest: authenticate,
        schema: {
          tags: ['training'],
          summary: 'Altera um exercício (treinos já registrados não mudam).',
          security,
          params: exerciseIdParams,
          body: exercisePatchSchema,
          response: { 200: exerciseResponse, 400: problemResponse, 404: problemResponse },
        },
      },
      async (request, reply) =>
        (await training.updateExercise(request.userId, request.params.id, request.body)) ??
        fail(reply, 404, EXERCISE_NOT_FOUND),
    );

    app.delete(
      '/exercises/:id',
      {
        onRequest: authenticate,
        schema: {
          tags: ['training'],
          summary: 'Exclui um exercício (treinos já registrados não mudam).',
          security,
          params: exerciseIdParams,
          response: { 204: z.null(), 404: problemResponse },
        },
      },
      async (request, reply) =>
        (await training.removeExercise(request.userId, request.params.id))
          ? reply.code(204).send(null)
          : fail(reply, 404, EXERCISE_NOT_FOUND),
    );

    app.get(
      '/exercises/:id/history',
      {
        onRequest: authenticate,
        schema: {
          tags: ['training'],
          summary: 'Histórico de cargas e repetições por data (H14).',
          security,
          params: exerciseIdParams,
          response: {
            200: z.array(
              z.object({ workoutId: z.uuid(), date: z.string(), sets: z.array(setResponse) }),
            ),
            404: problemResponse,
          },
        },
      },
      async (request, reply) =>
        (await training.history(request.userId, request.params.id)) ??
        fail(reply, 404, EXERCISE_NOT_FOUND),
    );

    app.get(
      '/workouts',
      {
        onRequest: authenticate,
        schema: {
          tags: ['training'],
          summary: 'Treinos do período (padrão: últimos 30 dias).',
          security,
          querystring: z.object({ from: z.string().optional(), to: z.string().optional() }),
          response: { 200: z.array(workoutResponse), 400: problemResponse },
        },
      },
      async (request, reply) => {
        const to = request.query.to ?? todayInSaoPaulo();
        const from = request.query.from ?? shiftDate(to, -(DEFAULT_RANGE_DAYS - 1));
        const range = workoutRangeSchema.safeParse({ from, to });
        if (!range.success) {
          return reply
            .code(400)
            .type('application/problem+json')
            .send(
              problem(400, 'Confira o período.', {
                errors: range.error.issues.map((issue) => ({
                  field: String(issue.path[0] ?? ''),
                  message: issue.message,
                })),
              }),
            );
        }
        return training.listWorkouts(request.userId, range.data.from, range.data.to);
      },
    );

    app.get(
      '/workouts/:id',
      {
        onRequest: authenticate,
        schema: {
          tags: ['training'],
          summary: 'Treino com exercícios e séries.',
          security,
          params: workoutIdParams,
          response: { 200: workoutResponse, 404: problemResponse },
        },
      },
      async (request, reply) =>
        (await training.getWorkout(request.userId, request.params.id)) ??
        fail(reply, 404, WORKOUT_NOT_FOUND),
    );

    app.put(
      '/workouts/:id',
      {
        onRequest: authenticate,
        schema: {
          tags: ['training'],
          summary: 'Registra ou substitui um treino pelo ID do app, com o gasto estimado (H14).',
          security,
          params: workoutIdParams,
          body: workoutInputSchema,
          response: {
            200: workoutResponse,
            201: workoutResponse,
            400: problemResponse,
            404: problemResponse,
            409: problemResponse,
          },
        },
      },
      async (request, reply) => {
        const result = await training.putWorkout(request.userId, request.params.id, request.body);
        if (result.status === 'not_found') return fail(reply, 404, WORKOUT_NOT_FOUND);
        if (result.status === 'exercise_not_found')
          return fail(reply, 404, EXERCISE_NOT_FOUND, 'exercise_not_found');
        if (result.status === 'weight_required')
          return fail(reply, 409, WEIGHT_REQUIRED, 'weight_required');
        return reply.code(result.status === 'created' ? 201 : 200).send(result.value);
      },
    );

    app.delete(
      '/workouts/:id',
      {
        onRequest: authenticate,
        schema: {
          tags: ['training'],
          summary: 'Exclui um treino (o saldo do dia é recalculado).',
          security,
          params: workoutIdParams,
          response: { 204: z.null(), 404: problemResponse },
        },
      },
      async (request, reply) =>
        (await training.removeWorkout(request.userId, request.params.id))
          ? reply.code(204).send(null)
          : fail(reply, 404, WORKOUT_NOT_FOUND),
    );
  };
}
