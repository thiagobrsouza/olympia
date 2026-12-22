// Rotas de perfil e metas: /api/v1/profile* (H05, H06). Contratos em .ohana/plano.md §4.
import {
  ACTIVITY_LEVELS,
  BIOLOGICAL_SEXES,
  GOALS,
  ONBOARDING_STEPS,
  profileInputSchema,
  targetsInputSchema,
} from '@olympia/shared';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AccessTokens } from '../../lib/security/access-token.ts';
import { requireAuth } from '../../plugins/authenticate.ts';
import { problem } from '../../plugins/errors.ts';
import type { ProfileService, ProfileView } from './service.ts';

const targetsResponse = z.object({
  kcal: z.number(),
  proteinG: z.number(),
  carbsG: z.number(),
  fatG: z.number(),
  waterMl: z.number(),
});
export const profileResponse = z.object({
  sex: z.enum(BIOLOGICAL_SEXES),
  birthDate: z.string(),
  heightCm: z.number(),
  activityLevel: z.enum(ACTIVITY_LEVELS),
  goal: z.enum(GOALS).nullable(),
  weightKg: z.number(),
  onboardingStep: z.enum(ONBOARDING_STEPS),
  targetsMode: z.enum(['auto', 'manual']),
  targets: targetsResponse.nullable(),
  bmr: z.number(),
  lastCheckInDate: z.string(),
  checkInDue: z.boolean(),
});
const problemResponse = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number(),
  detail: z.string().optional(),
  code: z.string().optional(),
  errors: z.array(z.object({ field: z.string(), message: z.string() })).optional(),
});

const NO_PROFILE = 'Você ainda não preencheu seus dados.';
const GOAL_FIRST = 'Escolha seu objetivo primeiro.';

interface Deps {
  profile: ProfileService;
  accessTokens: AccessTokens;
}

export function profileRoutes({ profile, accessTokens }: Deps) {
  return async function plugin(fastify: FastifyInstance) {
    const app = fastify.withTypeProvider<ZodTypeProvider>();
    const authenticate = requireAuth(accessTokens);
    const fail = (reply: FastifyReply, status: number, detail: string, code?: string) =>
      reply
        .code(status)
        .type('application/problem+json')
        .send(problem(status, detail, code ? { code } : {}));

    const sendTargetsResult = (
      reply: FastifyReply,
      result: Awaited<ReturnType<ProfileService['setTargets']>>,
    ) => {
      if (result === 'not_found') return fail(reply, 404, NO_PROFILE);
      if (result === 'goal_required') return fail(reply, 409, GOAL_FIRST, 'goal_required');
      if (result === 'below_bmr') {
        return fail(
          reply,
          422,
          'Essa meta fica abaixo do que seu corpo gasta em repouso. Confirme se é isso mesmo.',
          'below_bmr',
        );
      }
      return result satisfies ProfileView;
    };

    app.get(
      '/profile',
      {
        onRequest: authenticate,
        schema: {
          tags: ['profile'],
          summary: 'Meus dados, objetivo e metas (H05, H06).',
          security: [{ bearerAuth: [] }],
          response: { 200: profileResponse, 404: problemResponse },
        },
      },
      async (request, reply) => (await profile.get(request.userId)) ?? fail(reply, 404, NO_PROFILE),
    );

    app.put(
      '/profile',
      {
        onRequest: authenticate,
        schema: {
          tags: ['profile'],
          summary: 'Salva meus dados e o objetivo; o primeiro preenchimento vira check-in (H05).',
          security: [{ bearerAuth: [] }],
          body: profileInputSchema,
          response: { 200: profileResponse, 400: problemResponse },
        },
      },
      async (request, reply) => {
        const result = await profile.save(request.userId, request.body);
        if (result === 'weight_required') {
          return fail(reply, 400, 'Informe seu peso.', 'weight_required');
        }
        if (result === 'weight_by_check_in') {
          return fail(reply, 400, 'Peso e medidas mudam pelo check-in.', 'weight_by_check_in');
        }
        return result;
      },
    );

    app.put(
      '/profile/targets',
      {
        onRequest: authenticate,
        schema: {
          tags: ['profile'],
          summary: 'Fixa metas manuais (H06). Abaixo da TMB exige confirmBelowBmr.',
          security: [{ bearerAuth: [] }],
          body: targetsInputSchema,
          response: {
            200: profileResponse,
            400: problemResponse,
            404: problemResponse,
            409: problemResponse,
            422: problemResponse,
          },
        },
      },
      async (request, reply) =>
        sendTargetsResult(reply, await profile.setTargets(request.userId, request.body)),
    );

    app.post(
      '/profile/targets/auto',
      {
        onRequest: authenticate,
        schema: {
          tags: ['profile'],
          summary: 'Volta às metas calculadas automaticamente (H06).',
          security: [{ bearerAuth: [] }],
          response: { 200: profileResponse, 404: problemResponse, 409: problemResponse },
        },
      },
      async (request, reply) =>
        sendTargetsResult(reply, await profile.useAutoTargets(request.userId)),
    );
  };
}
