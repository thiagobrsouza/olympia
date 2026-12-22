import { messages } from '../../i18n/pt-BR';

/** Erro de API no formato problem+json (RFC 9457), já com a mensagem para a tela. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
    readonly code?: string,
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(detail);
  }

  /** Sem conexão com a API (status 0). */
  get isNetwork() {
    return this.status === 0;
  }

  static network() {
    return new ApiError(0, messages.api.network);
  }

  static async fromResponse(response: Response): Promise<ApiError> {
    try {
      const body = (await response.json()) as {
        detail?: string;
        code?: string;
        errors?: { field: string; message: string }[];
      };
      const fieldErrors = Object.fromEntries(
        (body.errors ?? []).map((error) => [error.field, error.message]),
      );
      return new ApiError(
        response.status,
        body.detail ?? messages.ui.genericError,
        body.code,
        fieldErrors,
      );
    } catch {
      return new ApiError(response.status, messages.ui.genericError);
    }
  }
}
