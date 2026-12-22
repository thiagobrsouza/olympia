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
import { healthRoutes } from './modules/health/routes.ts';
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

export interface AppDependencies {
  config: Config;
  database: Database;
  logger?: FastifyServerOptions['logger'];
}

export async function buildApp({ config, database, logger }: AppDependencies) {
  const app = Fastify({
    logger: logger ?? {
      level: config.logLevel,
      redact: { paths: REDACTED_PATHS, censor: '[oculto]' },
    },
    trustProxy: config.env === 'production',
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandlers(app);

  const isDev = config.env === 'development';
  await app.register(helmet, { contentSecurityPolicy: isDev ? false : undefined });
  await app.register(cors, { origin: config.corsOrigins, credentials: true });
  await app.register(cookie);
  await app.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
    errorResponseBuilder: (_request, context) => ({
      statusCode: 429,
      type: 'about:blank',
      title: 'Muitas tentativas',
      status: 429,
      detail: `Muitas tentativas, tenta de novo em ${Math.ceil(context.ttl / 1000)} segundos.`,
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
  // Rotas de negócio entram aqui com o prefixo /api/v1, uma por funcionalidade.

  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;
