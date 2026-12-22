// Login com Google (H04, ADR-007): valida o ID token que o app recebeu do Google.
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

export const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

/** Quem o Google diz que a pessoa é. Só sai daqui com e-mail verificado pelo Google. */
export interface GoogleIdentity {
  sub: string;
  email: string;
  name: string;
}

export interface GoogleVerifier {
  /** null: token inválido, vencido, de outro app ou com e-mail não verificado. */
  verify(idToken: string): Promise<GoogleIdentity | null>;
}

/**
 * Verificador real: confere assinatura (chaves públicas do Google), emissor, público
 * (os Client IDs do app) e validade. Sem `google-auth-library` (ADR-007).
 */
export function createGoogleVerifier({
  clientIds,
  keys = createRemoteJWKSet(new URL(GOOGLE_JWKS_URL)),
}: {
  clientIds: string[];
  keys?: JWTVerifyGetKey;
}): GoogleVerifier {
  return {
    async verify(idToken) {
      try {
        const { payload } = await jwtVerify(idToken, keys, {
          issuer: GOOGLE_ISSUERS,
          audience: clientIds,
          algorithms: ['RS256'],
        });
        const { sub, email, email_verified: verified, name } = payload as Record<string, unknown>;
        if (typeof sub !== 'string' || typeof email !== 'string' || verified !== true) return null;
        const normalized = email.trim().toLowerCase();
        return {
          sub,
          email: normalized,
          name:
            typeof name === 'string' && name.trim()
              ? name.trim().slice(0, 80)
              : normalized.split('@')[0]!,
        };
      } catch {
        return null;
      }
    },
  };
}

/** Versão falsa para testes: só aceita os tokens cadastrados. */
export function createFakeGoogleVerifier(identities: Record<string, GoogleIdentity> = {}) {
  return {
    identities,
    verify: async (idToken: string) => identities[idToken] ?? null,
  } satisfies GoogleVerifier & { identities: Record<string, GoogleIdentity> };
}
