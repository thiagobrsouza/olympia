import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './config.ts';

/** Variáveis mínimas válidas (segredos só de teste). */
const SECRETS = {
  JWT_SECRET: 'x'.repeat(32),
  ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
};

describe('loadConfig', () => {
  it('monta a URL do banco a partir das variáveis do PostgreSQL', () => {
    const config = loadConfig({ ...SECRETS, POSTGRES_PASSWORD: 's3nh@!', DB_PORT: '5442' });
    expect(config.databaseUrl).toBe('postgres://olympia:s3nh%40!@localhost:5442/olympia');
    expect(config.port).toBe(3000);
    expect(config.env).toBe('development');
  });

  it('usa DATABASE_URL quando informada', () => {
    const config = loadConfig({ ...SECRETS, DATABASE_URL: 'postgres://u:p@db:5432/x' });
    expect(config.databaseUrl).toBe('postgres://u:p@db:5432/x');
  });

  it('separa as origens de CORS por vírgula', () => {
    const config = loadConfig({
      ...SECRETS,
      POSTGRES_PASSWORD: 'x',
      CORS_ORIGINS: 'http://a.test, http://b.test,',
    });
    expect(config.corsOrigins).toEqual(['http://a.test', 'http://b.test']);
  });

  it('explica o que falta quando não há senha do banco', () => {
    expect(() => loadConfig({ ...SECRETS })).toThrow(ConfigError);
    expect(() => loadConfig({ ...SECRETS })).toThrow(/POSTGRES_PASSWORD/);
  });

  it('recusa valores inválidos', () => {
    expect(() => loadConfig({ ...SECRETS, POSTGRES_PASSWORD: 'x', PORT: 'abc' })).toThrow(/PORT/);
  });

  it('exige segredos válidos (JWT e chave de criptografia de 32 bytes)', () => {
    const base = { POSTGRES_PASSWORD: 'x' };
    expect(() => loadConfig(base)).toThrow(/JWT_SECRET/);
    expect(() => loadConfig({ ...base, ...SECRETS, JWT_SECRET: 'curto' })).toThrow(/32 caracteres/);
    expect(() => loadConfig({ ...base, ...SECRETS, ENCRYPTION_KEY: 'YWJj' })).toThrow(/32 bytes/);
  });

  it('lê SMTP, endereço do app e remetente', () => {
    const config = loadConfig({
      ...SECRETS,
      POSTGRES_PASSWORD: 'x',
      APP_URL: 'https://olympia.test/',
      SMTP_HOST: 'smtp.test',
      SMTP_PORT: '465',
      SMTP_SECURE: 'true',
      SMTP_USER: 'u',
      SMTP_PASSWORD: 'p',
    });
    expect(config.appUrl).toBe('https://olympia.test');
    expect(config.encryptionKey).toHaveLength(32);
    expect(config.smtp).toMatchObject({
      host: 'smtp.test',
      port: 465,
      secure: true,
      auth: { user: 'u', pass: 'p' },
    });
  });
});
