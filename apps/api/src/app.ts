// Monta a aplicação Fastify. Usado pelo servidor (server.ts) e pelos testes (app.inject()).
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyServerOptions } from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import type { Config } from './config.ts';
import type { Database } from './db/client.ts';
import { createGoogleVerifier, type GoogleVerifier } from './lib/google/id-token.ts';
import { createSmtpMailer, type Mailer } from './lib/mail/mailer.ts';
import { createAccessTokens } from './lib/security/access-token.ts';
import { authRoutes } from './modules/auth/routes.ts';
import { createAuthService } from './modules/auth/service.ts';
import { diaryRoutes } from './modules/diary/routes.ts';
import { createDiaryService } from './modules/diary/service.ts';
import { foodsRoutes } from './modules/foods/routes.ts';
import { mealTemplatesRoutes } from './modules/meal-templates/routes.ts';
import { createMealTemplatesService } from './modules/meal-templates/service.ts';
import { createFoodsService } from './modules/foods/service.ts';
import { profileRoutes } from './modules/profile/routes.ts';
import { createProfileService } from './modules/profile/service.ts';
import { checkInsRoutes } from './modules/check-ins/routes.ts';
import { createCheckInsService } from './modules/check-ins/service.ts';
import { trainingRoutes } from './modules/training/routes.ts';
import { createTrainingService } from './modules/training/service.ts';
import { healthRoutes } from './modules/health/routes.ts';
import { createFieldCipher } from './lib/security/field-cipher.ts';
import { registerErrorHandlers } from './plugins/errors.ts';

/** Campos que nunca podem aparecer nos logs (ADR-016). */
export const REDACTED_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.password',
  '*.newPassword',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.idToken',
  '*.email',
];

/** Parâmetros de URL com texto livre da pessoa (ex.: o que ela come), ocultos nos logs. */
const PRIVATE_QUERY_PARAMS = ['q'];

/** URL para log: valores de parâmetros de texto livre viram "[oculto]". */
export function logSafeUrl(url: string): string {
  const [path, query] = url.split('?', 2);
  if (!query) return url;
  const params = query.split('&').map((pair) => {
    const name = pair.split('=', 1)[0]!;
    return PRIVATE_QUERY_PARAMS.includes(name) ? `${name}=[oculto]` : pair;
  });
  return `${path}?${params.join('&')}`;
}

/** "40 segundos" ou "12 minutos", para a mensagem de muitas tentativas. */
export function retryText(ttlMs: number): string {
  const seconds = Math.ceil(ttlMs / 1000);
  if (seconds < 60) return `${seconds} segundos`;
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? '1 minuto' : `${minutes} minutos`;
}

export interface AppDependencies {
  config: Config;
  database: Database;
  logger?: FastifyServerOptions['logger'];
  /** Envio de e-mail; padrão: SMTP da configuração. Os testes usam a versão em memória. */
  mailer?: Mailer;
  /** Verificador do ID token do Google; null desliga, ausente usa o real se houver Client ID. */
  google?: GoogleVerifier | null;
}

export async function buildApp({ config, database, logger, mailer, google }: AppDependencies) {
  const app = Fastify({
    logger: logger ?? {
      level: config.logLevel,
      redact: { paths: REDACTED_PATHS, censor: '[oculto]' },
      serializers: {
        req: (request: { method: string; url: string; host?: string }) => ({
          method: request.method,
          url: logSafeUrl(request.url),
          host: request.host,
        }),
      },
    },
    trustProxy: config.env === 'production',
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorateRequest('userId', '');

  // Lista de rotas registradas (usada pelo teste de isolamento para achar rotas com :id).
  const routeList: { method: string; url: string }[] = [];
  app.addHook('onRoute', (route) => {
    for (const method of [route.method].flat()) routeList.push({ method, url: route.url });
  });
  app.decorate('routeList', routeList);
  registerErrorHandlers(app);

  const isDev = config.env === 'development';
  await app.register(helmet, { contentSecurityPolicy: isDev ? false : undefined });
  // Métodos explícitos: o padrão do plugin não inclui PUT, PATCH e DELETE no preflight.
  await app.register(cors, {
    origin: config.corsOrigins,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
  });
  await app.register(cookie);
  await app.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
    // O plugin lança este objeto; o tratador de erros (plugins/errors.ts) monta o problem+json.
    errorResponseBuilder: (_request, context) => ({
      statusCode: 429,
      message: `Muitas tentativas, tenta de novo em ${retryText(context.ttl)}.`,
    }),
  });

  await app.register(swagger, {
    openapi: {
      info: {
        title: 'Olympia API',
        description: 'API do Olympia: alimentação, água, treino e evolução.',
        version: '0.1.0',
      },
      servers: [],
      components: {
        securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      },
    },
    transform: jsonSchemaTransform,
  });
  if (isDev) {
    await app.register(swaggerUi, { routePrefix: '/docs' });
  }

  await app.register(healthRoutes(database));

  // Rotas de negócio: prefixo /api/v1, uma por funcionalidade.
  const accessTokens = createAccessTokens(config.jwtSecret);
  const auth = createAuthService({
    database,
    mailer: mailer ?? createSmtpMailer(config.smtp),
    accessTokens,
    appUrl: config.appUrl,
    log: app.log,
  });
  const googleVerifier =
    google !== undefined
      ? google
      : config.googleClientIds.length > 0
        ? createGoogleVerifier({ clientIds: config.googleClientIds })
        : null;
  await app.register(
    authRoutes({ auth, accessTokens, corsOrigins: config.corsOrigins, google: googleVerifier }),
    {
      prefix: '/api/v1',
    },
  );
  const cipher = createFieldCipher(config.encryptionKey);
  const profile = createProfileService({ database, cipher });
  await app.register(profileRoutes({ profile, accessTokens }), { prefix: '/api/v1' });
  const checkIns = createCheckInsService({ database, cipher, profile });
  await app.register(checkInsRoutes({ checkIns, accessTokens }), { prefix: '/api/v1' });
  await app.register(foodsRoutes({ foods: createFoodsService({ database }), accessTokens }), {
    prefix: '/api/v1',
  });
  const training = createTrainingService({ database, profile });
  await app.register(trainingRoutes({ training, accessTokens }), { prefix: '/api/v1' });
  const diary = createDiaryService({ database, profile, training });
  await app.register(diaryRoutes({ diary, accessTokens }), { prefix: '/api/v1' });
  const mealTemplates = createMealTemplatesService({ database, diary });
  await app.register(mealTemplatesRoutes({ mealTemplates, accessTokens }), { prefix: '/api/v1' });

  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;

declare module 'fastify' {
  interface FastifyInstance {
    routeList: { method: string; url: string }[];
  }
}
