// Verificador do ID token do Google com chaves geradas no teste (sem rede).
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTPayload } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { createGoogleVerifier, type GoogleVerifier } from './id-token.ts';

const CLIENT_ID = 'app.apps.googleusercontent.com';
let privateKey: CryptoKey;
let verifier: GoogleVerifier;

beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  privateKey = pair.privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'RS256' };
  verifier = createGoogleVerifier({
    clientIds: [CLIENT_ID],
    keys: createLocalJWKSet({ keys: [jwk] }),
  });
});

const sign = (claims: JWTPayload, options: { iss?: string; aud?: string; exp?: string } = {}) =>
  new SignJWT({ email: 'Bia@Exemplo.com', email_verified: true, name: ' Bia Lima ', ...claims })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setSubject('google-sub-1')
    .setIssuer(options.iss ?? 'https://accounts.google.com')
    .setAudience(options.aud ?? CLIENT_ID)
    .setIssuedAt()
    .setExpirationTime(options.exp ?? '1h')
    .sign(privateKey);

describe('ID token do Google (H04)', () => {
  it('aceita token válido e normaliza e-mail e nome', async () => {
    expect(await verifier.verify(await sign({}))).toEqual({
      sub: 'google-sub-1',
      email: 'bia@exemplo.com',
      name: 'Bia Lima',
    });
    expect(await verifier.verify(await sign({}, { iss: 'accounts.google.com' }))).not.toBeNull();
    // Sem nome: usa o começo do e-mail.
    expect((await verifier.verify(await sign({ name: undefined })))?.name).toBe('bia');
  });

  it('recusa outro app, outro emissor, vencido, e-mail não verificado e lixo', async () => {
    const refused = [
      await sign({}, { aud: 'outro-app' }),
      await sign({}, { iss: 'https://evil.example' }),
      await sign({}, { exp: '-1m' }),
      await sign({ email_verified: false }),
      await sign({ email: undefined }),
      'nao-e-um-jwt',
    ];
    for (const token of refused) expect(await verifier.verify(token)).toBeNull();
  });
});
