// Respostas de erro no formato RFC 9457 (application/problem+json). Ver .ohana/plano.md §4.
import type { FastifyError, FastifyInstance } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  isResponseSerializationError,
} from 'fastify-type-provider-zod';

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail?: string;
  errors?: { field: string; message: string }[];
  /** Código estável para o app decidir o que mostrar (ex.: "email_not_verified"). */
  code?: string;
}

const TITLES: Record<number, string> = {
  400: 'Dados inválidos',
  401: 'Não autenticado',
  403: 'Acesso negado',
  404: 'Não encontrado',
  409: 'Conflito',
  422: 'Confirmação necessária',
  429: 'Muitas tentativas',
  500: 'Erro interno',
  503: 'Serviço indisponível',
};

export function problem(
  status: number,
  detail?: string,
  extra?: Partial<ProblemDetails>,
): ProblemDetails {
  return {
    type: 'about:blank',
    title: TITLES[status] ?? 'Erro',
    status,
    ...(detail ? { detail } : {}),
    ...extra,
  };
}

export function registerErrorHandlers(app: FastifyInstance): void {
  app.setNotFoundHandler((request, reply) => {
    reply
      .code(404)
      .type('application/problem+json')
      .send(problem(404, `Rota ${request.method} ${request.url} não existe.`));
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    reply.type('application/problem+json');

    if (hasZodFastifySchemaValidationErrors(error)) {
      const errors = error.validation.map((issue) => ({
        field: issue.instancePath.replace(/^\//, '').replaceAll('/', '.') || '(corpo)',
        message: issue.message ?? 'Valor inválido',
      }));
      return reply.code(400).send(problem(400, 'Confira os campos destacados.', { errors }));
    }

    if (isResponseSerializationError(error)) {
      request.log.error({ err: error }, 'Resposta fora do contrato');
      return reply.code(500).send(problem(500, 'Algo deu errado do nosso lado. Tenta de novo?'));
    }

    const status = error.statusCode ?? 500;
    if (status >= 500) {
      request.log.error({ err: error }, 'Erro inesperado');
      return reply
        .code(status)
        .send(problem(status, 'Algo deu errado do nosso lado. Tenta de novo?'));
    }
    return reply.code(status).send(problem(status, error.message));
  });
}
