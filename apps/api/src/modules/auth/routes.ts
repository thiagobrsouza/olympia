// Rotas de conta e sessão: /api/v1/auth/* e /api/v1/me (H01–H03). Contratos em .ohana/plano.md §4.
import {
  changeEmailSchema,
  changePasswordSchema,
  confirmEmailChangeSchema,
  consentInputSchema,
  updateNameSchema,
  deleteAccountRequestSchema,
  googleSignInSchema,
  emailOnlySchema,
  linkTokenSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  TERMS_VERSION,
} from '@olympia/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { GoogleIdentity, GoogleVerifier } from '../../lib/google/id-token.ts';
import { ACCESS_TOKEN_TTL_SECONDS, type AccessTokens } from '../../lib/security/access-token.ts';
import { requireAuth } from '../../plugins/authenticate.ts';
import { problem } from '../../plugins/errors.ts';
import { REFRESH_TOKEN_TTL_MS, type AuthService, type Session } from './service.ts';

export const REFRESH_COOKIE = 'olympia_refresh';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

const GENERIC_REGISTER_MESSAGE = 'Se este e-mail puder ser usado, você vai receber um e-mail.';
const GENERIC_FORGOT_MESSAGE =
  'Se existir uma conta com este e-mail, você vai receber um link para criar uma nova senha.';
const EXPIRED_LINK = 'Esse link expirou ou já foi usado. Peça outro, por favor.';
const EMAIL_CHANGE_SENT =
  'Enviamos um link para o e-mail novo. O e-mail da conta só muda depois de você confirmar.';

const messageResponse = z.object({ message: z.string() });
const problemResponse = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number(),
  detail: z.string().optional(),
  code: z.string().optional(),
  errors: z.array(z.object({ field: z.string(), message: z.string() })).optional(),
});
const meResponse = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  /** false: conta só com Google (confirma a exclusão com o Google). */
  hasPassword: z.boolean(),
  onboardingStep: z.enum(['profile', 'goal', 'targets', 'done']),
  consents: z.array(
    z.object({
      kind: z.enum(['terms', 'health_data']),
      version: z.string(),
      acceptedAt: z.string(),
    }),
  ),
});
const sessionResponse = z.object({
  accessToken: z.string(),
  expiresIn: z.number(),
  refreshToken: z.string().optional(),
});
const googleSessionResponse = sessionResponse.extend({ needsConsent: z.boolean() });
const clientHeader = z.object({ 'x-client': z.enum(['native', 'web']).default('native') });
/** Corpo opcional: na web o token vem do cookie e a requisição pode ir sem corpo. */
const refreshBody = z.object({ refreshToken: z.string().max(200).optional() }).nullish();

/** Limite de tentativas das rotas de conta (ADR-016): 5 a cada 15 min por IP (+ e-mail quando houver). */
const authRateLimit = (byEmail: boolean) => ({
  rateLimit: {
    max: 5,
    timeWindow: '15 minutes',
    hook: 'preHandler' as const,
    keyGenerator: (request: FastifyRequest) => {
      const email = (request.body as { email?: unknown } | undefined)?.email;
      return byEmail && typeof email === 'string'
        ? `${request.ip}:${email.trim().toLowerCase()}`
        : request.ip;
    },
  },
});

interface Deps {
  auth: AuthService;
  accessTokens: AccessTokens;
  corsOrigins: string[];
  /** null: login com Google não configurado (sem GOOGLE_CLIENT_IDS). */
  google: GoogleVerifier | null;
}

export function authRoutes({ auth, accessTokens, corsOrigins, google }: Deps) {
  return async function plugin(fastify: FastifyInstance) {
    const app = fastify.withTypeProvider<ZodTypeProvider>();
    const authenticate = requireAuth(accessTokens);

    const setRefreshCookie = (reply: FastifyReply, token: string) =>
      reply.setCookie(REFRESH_COOKIE, token, {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        path: REFRESH_COOKIE_PATH,
        maxAge: REFRESH_TOKEN_TTL_MS / 1000,
      });
    const clearRefreshCookie = (reply: FastifyReply) =>
      reply.clearCookie(REFRESH_COOKIE, { path: REFRESH_COOKIE_PATH });

    /** Na web o refresh token vai em cookie; no nativo, no corpo da resposta. */
    const sendSession = (reply: FastifyReply, client: 'native' | 'web', session: Session) => {
      const body = { accessToken: session.accessToken, expiresIn: ACCESS_TOKEN_TTL_SECONDS };
      if (client === 'web') {
        setRefreshCookie(reply, session.refreshToken);
        return body;
      }
      return { ...body, refreshToken: session.refreshToken };
    };

    /** Refresh token do corpo (nativo) ou do cookie (web, só de uma origem autorizada: CSRF). */
    const readRefreshToken = (request: FastifyRequest, bodyToken: string | undefined) => {
      if (bodyToken) return bodyToken;
      const origin = request.headers.origin;
      if (origin && !corsOrigins.includes(origin)) return undefined;
      return request.cookies[REFRESH_COOKIE];
    };

    const GOOGLE_FAILED = 'Não deu para entrar com o Google.';
    const googleUnavailable = (reply: FastifyReply) =>
      reply
        .code(503)
        .type('application/problem+json')
        .send(
          problem(503, 'Entrar com o Google ainda não está disponível. Use e-mail e senha.', {
            code: 'google_unavailable',
          }),
        );

    const unverified = (reply: FastifyReply) =>
      reply
        .code(403)
        .type('application/problem+json')
        .send(
          problem(403, 'Confirma seu e-mail para continuar. Se precisar, a gente reenvia o link.', {
            code: 'email_not_verified',
          }),
        );

    app.post(
      '/auth/register',
      {
        config: authRateLimit(false),
        schema: {
          tags: ['auth'],
          summary: 'Cria a conta (H01). Mesma resposta se o e-mail já existir.',
          body: registerSchema,
          response: { 202: messageResponse, 400: problemResponse },
        },
      },
      async (request, reply) => {
        if (request.body.termsVersion !== TERMS_VERSION) {
          return reply
            .code(400)
            .type('application/problem+json')
            .send(
              problem(400, 'Os termos foram atualizados. Recarregue a página e aceite de novo.', {
                code: 'terms_outdated',
              }),
            );
        }
        await auth.register(request.body);
        return reply.code(202).send({ message: GENERIC_REGISTER_MESSAGE });
      },
    );

    app.post(
      '/auth/verify-email',
      {
        schema: {
          tags: ['auth'],
          summary: 'Confirma o e-mail pelo link recebido.',
          body: z.object({ token: linkTokenSchema }),
          response: { 204: z.null().describe('Sem conteúdo'), 400: problemResponse },
        },
      },
      async (request, reply) => {
        if (!(await auth.verifyEmail(request.body.token))) {
          return reply
            .code(400)
            .type('application/problem+json')
            .send(problem(400, EXPIRED_LINK, { code: 'link_expired' }));
        }
        return reply.code(204).send(null);
      },
    );

    app.post(
      '/auth/resend-verification',
      {
        config: authRateLimit(true),
        schema: {
          tags: ['auth'],
          summary: 'Reenvia o e-mail de confirmação (resposta sempre igual).',
          body: emailOnlySchema,
          response: { 202: messageResponse },
        },
      },
      async (request, reply) => {
        await auth.resendVerification(request.body.email);
        return reply.code(202).send({ message: GENERIC_REGISTER_MESSAGE });
      },
    );

    app.post(
      '/auth/login',
      {
        config: authRateLimit(true),
        schema: {
          tags: ['auth'],
          summary: 'Entra com e-mail e senha (H02).',
          headers: clientHeader,
          body: loginSchema,
          response: { 200: sessionResponse, 401: problemResponse, 403: problemResponse },
        },
      },
      async (request, reply) => {
        const result = await auth.login(request.body.email, request.body.password);
        if (result === 'invalid') {
          return reply
            .code(401)
            .type('application/problem+json')
            .send(problem(401, 'E-mail ou senha incorretos.', { code: 'invalid_credentials' }));
        }
        if (result === 'email_not_verified') return unverified(reply);
        return sendSession(reply, request.headers['x-client'], result);
      },
    );

    app.post(
      '/auth/google',
      {
        config: authRateLimit(false),
        schema: {
          tags: ['auth'],
          summary: 'Entra com o Google pelo ID token (H04); cria ou vincula a conta.',
          headers: clientHeader,
          body: googleSignInSchema,
          response: {
            200: googleSessionResponse,
            400: problemResponse,
            401: problemResponse,
            409: problemResponse,
            503: problemResponse,
          },
        },
      },
      async (request, reply) => {
        if (!google) return googleUnavailable(reply);
        const identity = await google.verify(request.body.idToken);
        if (!identity) {
          return reply
            .code(401)
            .type('application/problem+json')
            .send(problem(401, GOOGLE_FAILED, { code: 'google_failed' }));
        }
        const result = await auth.googleSignIn(identity);
        if (result === 'conflict') {
          return reply
            .code(409)
            .type('application/problem+json')
            .send(
              problem(
                409,
                'Este e-mail já está ligado a outra conta Google. Entre com e-mail e senha.',
                { code: 'google_conflict' },
              ),
            );
        }
        return {
          ...sendSession(reply, request.headers['x-client'], result),
          needsConsent: result.needsConsent,
        };
      },
    );

    app.post(
      '/auth/refresh',
      {
        schema: {
          tags: ['auth'],
          summary: 'Troca o refresh token por um novo par (rotação; reuso revoga a sessão).',
          headers: clientHeader,
          body: refreshBody,
          response: { 200: sessionResponse, 401: problemResponse, 403: problemResponse },
        },
      },
      async (request, reply) => {
        const token = readRefreshToken(request, request.body?.refreshToken);
        const result = token ? await auth.refresh(token) : 'invalid';
        if (result === 'invalid') {
          clearRefreshCookie(reply);
          return reply
            .code(401)
            .type('application/problem+json')
            .send(problem(401, 'Sua sessão expirou. Entra de novo, por favor.'));
        }
        if (result === 'email_not_verified') {
          clearRefreshCookie(reply);
          return unverified(reply);
        }
        return sendSession(reply, request.headers['x-client'], result);
      },
    );

    app.post(
      '/auth/logout',
      {
        preHandler: authenticate,
        schema: {
          tags: ['auth'],
          summary: 'Sai: revoga a sessão deste aparelho.',
          security: [{ bearerAuth: [] }],
          body: refreshBody,
        },
      },
      async (request, reply) => {
        await auth.logout(request.userId, readRefreshToken(request, request.body?.refreshToken));
        clearRefreshCookie(reply);
        return reply.code(204).send();
      },
    );

    app.post(
      '/auth/forgot-password',
      {
        config: authRateLimit(true),
        schema: {
          tags: ['auth'],
          summary: 'Envia o link de nova senha (resposta sempre igual) (H03).',
          body: emailOnlySchema,
          response: { 202: messageResponse },
        },
      },
      async (request, reply) => {
        await auth.forgotPassword(request.body.email);
        return reply.code(202).send({ message: GENERIC_FORGOT_MESSAGE });
      },
    );

    app.post(
      '/auth/reset-password',
      {
        config: authRateLimit(false),
        schema: {
          tags: ['auth'],
          summary: 'Define a nova senha pelo link e encerra todas as sessões (H03).',
          body: resetPasswordSchema,
          response: { 204: z.null().describe('Sem conteúdo'), 400: problemResponse },
        },
      },
      async (request, reply) => {
        if (!(await auth.resetPassword(request.body.token, request.body.password))) {
          return reply
            .code(400)
            .type('application/problem+json')
            .send(problem(400, EXPIRED_LINK, { code: 'link_expired' }));
        }
        return reply.code(204).send(null);
      },
    );

    // Dados de acesso (H22, ADR-037). Fica em /auth porque o cookie da web só vai para /auth.
    app.post(
      '/auth/change-password',
      {
        preHandler: authenticate,
        config: authRateLimit(false),
        schema: {
          tags: ['conta'],
          summary: 'Troca a senha (pede a atual) e encerra as outras sessões (H22).',
          security: [{ bearerAuth: [] }],
          body: changePasswordSchema,
          response: {
            204: z.null().describe('Sem conteúdo'),
            400: problemResponse,
            403: problemResponse,
          },
        },
      },
      async (request, reply) => {
        const { currentPassword, newPassword, refreshToken } = request.body;
        const result = await auth.changePassword(
          request.userId,
          { currentPassword, newPassword },
          readRefreshToken(request, refreshToken),
        );
        if (result === 'wrong_password') {
          return reply
            .code(403)
            .type('application/problem+json')
            .send(
              problem(403, 'Senha atual incorreta.', {
                code: 'wrong_password',
                errors: [{ field: 'currentPassword', message: 'Senha atual incorreta.' }],
              }),
            );
        }
        if (result === 'current_required') {
          return reply
            .code(400)
            .type('application/problem+json')
            .send(
              problem(400, 'Informe sua senha atual.', {
                code: 'validation_error',
                errors: [{ field: 'currentPassword', message: 'Informe sua senha atual.' }],
              }),
            );
        }
        return reply.code(204).send(null);
      },
    );

    app.post(
      '/auth/confirm-email-change',
      {
        config: authRateLimit(false),
        schema: {
          tags: ['conta'],
          summary: 'Conclui a troca de e-mail pelo link enviado ao e-mail novo (H22).',
          body: confirmEmailChangeSchema,
          response: { 204: z.null().describe('Sem conteúdo'), 400: problemResponse },
        },
      },
      async (request, reply) => {
        if (!(await auth.confirmEmailChange(request.body.token))) {
          return reply
            .code(400)
            .type('application/problem+json')
            .send(problem(400, EXPIRED_LINK, { code: 'link_expired' }));
        }
        return reply.code(204).send(null);
      },
    );

    app.patch(
      '/me',
      {
        preHandler: authenticate,
        schema: {
          tags: ['conta'],
          summary: 'Altera o nome (H22).',
          security: [{ bearerAuth: [] }],
          body: updateNameSchema,
          response: { 200: meResponse, 400: problemResponse, 401: problemResponse },
        },
      },
      async (request, reply) => {
        await auth.updateName(request.userId, request.body.name);
        const me = await auth.getMe(request.userId);
        if (!me) {
          return reply
            .code(401)
            .type('application/problem+json')
            .send(problem(401, 'Sua sessão expirou. Entra de novo, por favor.'));
        }
        return me;
      },
    );

    app.post(
      '/me/email',
      {
        preHandler: authenticate,
        config: authRateLimit(false),
        schema: {
          tags: ['conta'],
          summary: 'Pede a troca de e-mail: link no e-mail novo, aviso no antigo (H22).',
          security: [{ bearerAuth: [] }],
          body: changeEmailSchema,
          response: {
            202: messageResponse,
            400: problemResponse,
            403: problemResponse,
            409: problemResponse,
          },
        },
      },
      async (request, reply) => {
        const result = await auth.requestEmailChange(
          request.userId,
          request.body.newEmail,
          request.body.password,
        );
        if (result === 'wrong_password') {
          return reply
            .code(403)
            .type('application/problem+json')
            .send(
              problem(403, 'Senha atual incorreta.', {
                code: 'wrong_password',
                errors: [{ field: 'password', message: 'Senha atual incorreta.' }],
              }),
            );
        }
        if (result === 'google_account') {
          return reply
            .code(409)
            .type('application/problem+json')
            .send(
              problem(409, 'Esta conta entra com o Google, então o e-mail é o da conta Google.', {
                code: 'google_account',
              }),
            );
        }
        if (result === 'same_email') {
          return reply
            .code(400)
            .type('application/problem+json')
            .send(
              problem(400, 'Esse já é o e-mail da sua conta.', {
                code: 'validation_error',
                errors: [{ field: 'newEmail', message: 'Esse já é o e-mail da sua conta.' }],
              }),
            );
        }
        return reply.code(202).send({ message: EMAIL_CHANGE_SENT });
      },
    );

    app.get(
      '/me',
      {
        preHandler: authenticate,
        schema: {
          tags: ['conta'],
          summary: 'Dados da conta logada.',
          security: [{ bearerAuth: [] }],
          response: { 200: meResponse, 401: problemResponse },
        },
      },
      async (request, reply) => {
        const me = await auth.getMe(request.userId);
        if (!me) {
          return reply
            .code(401)
            .type('application/problem+json')
            .send(problem(401, 'Sua sessão expirou. Entra de novo, por favor.'));
        }
        return me;
      },
    );

    app.post(
      '/me/consents',
      {
        preHandler: authenticate,
        schema: {
          tags: ['conta'],
          summary: 'Registra um aceite da versão vigente dos termos (ADR-017).',
          security: [{ bearerAuth: [] }],
          body: consentInputSchema,
          response: { 201: z.null().describe('Sem conteúdo'), 400: problemResponse },
        },
      },
      async (request, reply) => {
        await auth.acceptConsent(request.userId, request.body.kind, request.body.version);
        return reply.code(201).send(null);
      },
    );

    app.delete(
      '/me',
      {
        preHandler: authenticate,
        // Limite por IP: confirmar com a senha não pode virar tentativa sem fim.
        config: authRateLimit(false),
        schema: {
          tags: ['conta'],
          summary: 'Exclui a conta e todos os dados, de forma definitiva (H17).',
          security: [{ bearerAuth: [] }],
          body: deleteAccountRequestSchema,
          response: {
            204: z.null().describe('Sem conteúdo'),
            400: problemResponse,
            403: problemResponse,
            409: problemResponse,
          },
        },
      },
      async (request, reply) => {
        const { password, googleIdToken } = request.body;
        let confirmation: { password: string } | { google: GoogleIdentity };
        if (googleIdToken) {
          if (!google) return googleUnavailable(reply);
          const identity = await google.verify(googleIdToken);
          if (!identity) {
            return reply
              .code(403)
              .type('application/problem+json')
              .send(problem(403, `${GOOGLE_FAILED} Nada foi apagado.`, { code: 'google_failed' }));
          }
          confirmation = { google: identity };
        } else {
          confirmation = { password: password! };
        }
        const result = await auth.deleteAccount(request.userId, confirmation);
        if (result === 'google_mismatch') {
          return reply
            .code(403)
            .type('application/problem+json')
            .send(
              problem(403, 'Entre com a mesma conta Google desta conta. Nada foi apagado.', {
                code: 'google_mismatch',
              }),
            );
        }
        if (result === 'wrong_password') {
          return reply
            .code(403)
            .type('application/problem+json')
            .send(problem(403, 'Senha incorreta. Nada foi apagado.', { code: 'wrong_password' }));
        }
        if (result === 'password_required') {
          return reply
            .code(409)
            .type('application/problem+json')
            .send(
              problem(
                409,
                'Esta conta entra com o Google; confirme entrando de novo com o Google.',
                {
                  code: 'google_reauth_required',
                },
              ),
            );
        }
        clearRefreshCookie(reply);
        return reply.code(204).send(null);
      },
    );
  };
}
