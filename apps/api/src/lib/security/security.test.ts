import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { ACCESS_TOKEN_TTL_SECONDS, createAccessTokens } from './access-token.ts';
import { createFieldCipher, DecryptionError } from './field-cipher.ts';
import { hashPassword, simulatePasswordCheck, verifyPassword } from './password.ts';
import { generateToken, hashToken } from './tokens.ts';

describe('senhas (Argon2id)', () => {
  it('gera hash Argon2id e confere a senha certa', async () => {
    const hash = await hashPassword('minha senha boa');
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(hash).not.toContain('minha senha boa');
    expect(await verifyPassword(hash, 'minha senha boa')).toBe(true);
    expect(await verifyPassword(hash, 'outra senha')).toBe(false);
  });

  it('hash ausente ou malformado conta como senha errada', async () => {
    expect(await verifyPassword(null, 'x')).toBe(false);
    expect(await verifyPassword('nao-e-hash', 'x')).toBe(false);
    expect(await simulatePasswordCheck('x')).toBe(false);
  });
});

describe('tokens opacos', () => {
  it('são aleatórios e o hash é estável', () => {
    const a = generateToken();
    expect(a).toMatch(/^[\w-]{43}$/);
    expect(generateToken()).not.toBe(a);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('criptografia de campo (AES-256-GCM)', () => {
  const cipher = createFieldCipher(Buffer.alloc(32, 7));

  it('cifra e decifra; o mesmo texto gera cifras diferentes', () => {
    const a = cipher.encrypt('1990-05-12');
    expect(a.toString('utf8')).not.toContain('1990');
    expect(cipher.encrypt('1990-05-12').equals(a)).toBe(false);
    expect(cipher.decrypt(a)).toBe('1990-05-12');
  });

  it('detecta adulteração, chave errada e formato inválido', () => {
    const data = cipher.encrypt('72.5');
    const tampered = Buffer.from(data);
    tampered[tampered.length - 1]! ^= 1;
    expect(() => cipher.decrypt(tampered)).toThrow(DecryptionError);
    expect(() => createFieldCipher(Buffer.alloc(32, 8)).decrypt(data)).toThrow(DecryptionError);
    expect(() => cipher.decrypt(Buffer.from([2, 0, 0]))).toThrow(DecryptionError);
    expect(() => createFieldCipher(Buffer.alloc(16))).toThrow(RangeError);
  });
});

describe('token de acesso (JWT)', () => {
  const tokens = createAccessTokens('s'.repeat(32));

  it('assina e valida o id do usuário', async () => {
    const jwt = await tokens.sign('user-1');
    expect(await tokens.verify(jwt)).toBe('user-1');
    expect(ACCESS_TOKEN_TTL_SECONDS).toBe(900);
  });

  it('recusa token adulterado, de outra chave ou vencido', async () => {
    const jwt = await tokens.sign('user-1');
    const [header, , signature] = jwt.split('.');
    const forgedPayload = Buffer.from(JSON.stringify({ sub: 'user-2' })).toString('base64url');
    expect(await tokens.verify(`${header}.${forgedPayload}.${signature}`)).toBeNull();
    expect(await createAccessTokens('o'.repeat(32)).verify(jwt)).toBeNull();

    const expired = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('user-1')
      .setIssuer('olympia-api')
      .setAudience('olympia-app')
      .setExpirationTime(Math.floor(Date.now() / 1000) - 10)
      .sign(new TextEncoder().encode('s'.repeat(32)));
    expect(await tokens.verify(expired)).toBeNull();
    expect(await tokens.verify('lixo')).toBeNull();
  });
});
