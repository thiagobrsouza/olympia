import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './config.ts';

describe('loadConfig', () => {
  it('monta a URL do banco a partir das variáveis do PostgreSQL', () => {
    const config = loadConfig({ POSTGRES_PASSWORD: 's3nh@!', DB_PORT: '5442' });
    expect(config.databaseUrl).toBe('postgres://olympia:s3nh%40!@localhost:5442/olympia');
    expect(config.port).toBe(3000);
    expect(config.env).toBe('development');
  });

  it('usa DATABASE_URL quando informada', () => {
    const config = loadConfig({ DATABASE_URL: 'postgres://u:p@db:5432/x' });
    expect(config.databaseUrl).toBe('postgres://u:p@db:5432/x');
  });

  it('separa as origens de CORS por vírgula', () => {
    const config = loadConfig({
      POSTGRES_PASSWORD: 'x',
      CORS_ORIGINS: 'http://a.test, http://b.test,',
    });
    expect(config.corsOrigins).toEqual(['http://a.test', 'http://b.test']);
  });

  it('explica o que falta quando não há senha do banco', () => {
    expect(() => loadConfig({})).toThrow(ConfigError);
    expect(() => loadConfig({})).toThrow(/POSTGRES_PASSWORD/);
  });

  it('recusa valores inválidos', () => {
    expect(() => loadConfig({ POSTGRES_PASSWORD: 'x', PORT: 'abc' })).toThrow(/PORT/);
  });
});
