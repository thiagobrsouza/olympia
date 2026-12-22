// Guarda das rotas autenticadas: valida o token de acesso (Bearer) e expõe request.userId.
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AccessTokens } from '../lib/security/access-token.ts';
import { problem } from './errors.ts';

declare module 'fastify' {
  interface FastifyRequest {
    /** Id do usuário autenticado. Só tem valor em rotas protegidas por requireAuth. */
    userId: string;
  }
}

export function requireAuth(accessTokens: AccessTokens) {
  return async function authenticate(request: FastifyRequest, reply: FastifyReply) {
    const header = request.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    const userId = token ? await accessTokens.verify(token) : null;
    if (!userId) {
      return reply
        .code(401)
        .type('application/problem+json')
        .send(problem(401, 'Sua sessão expirou. Entra de novo, por favor.'));
    }
    request.userId = userId;
  };
}
