import type { z } from 'zod';
import { ApiError } from '../../lib/api';
import { messages } from '../../i18n/pt-BR';

export type FieldErrors = Record<string, string>;

/** Primeiro erro de cada campo de uma validação Zod. */
export function zodFieldErrors(error: z.ZodError): FieldErrors {
  const result: FieldErrors = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? '');
    result[field] ??= issue.message;
  }
  return result;
}

/** Mensagem geral de um erro qualquer vindo da API. */
export const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.detail : messages.ui.genericError;
