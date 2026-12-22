import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createTestApp, testConfig } from '../test/helpers.ts';
import { buildApp, logSafeUrl, retryText } from './app.ts';
import { createDatabase } from './db/client.ts';

describe('aplicação (integração com PostgreSQL real)', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;

  beforeAll(async () => {
    ctx = await createTestApp();
    // Rotas só de teste para exercitar o tratamento de erros.
    ctx.app.post(
      '/_test/validation',
      { schema: { body: z.object({ name: z.string().min(1), age: z.number().int() }) } },
      async () => ({ ok: true }),
    );
    ctx.app.get('/_test/conflict', async () => {
      throw Object.assign(new Error('Esse registro já existe.'), { statusCode: 409 });
    });
    ctx.app.get('/_test/crash', async () => {
      throw new Error('detalhe interno que não pode vazar');
    });
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('GET /health responde ok com o banco no ar', async () => {
    const response = await ctx.app.inject({ method: 'GET', url: '/health' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok', db: 'ok' });
  });

  it('a migração inicial criou as extensões necessárias', async () => {
    const rows = await ctx.database.sql<{ extname: string }[]>`
      select extname from pg_extension where extname in ('citext', 'pg_trgm', 'unaccent')`;
    expect(rows.map((row) => row.extname).sort()).toEqual(['citext', 'pg_trgm', 'unaccent']);
  });

  it('rota inexistente devolve 404 em problem+json', async () => {
    const response = await ctx.app.inject({ method: 'GET', url: '/nao-existe' });
    expect(response.statusCode).toBe(404);
    expect(response.headers['content-type']).toContain('application/problem+json');
    expect(response.json()).toMatchObject({ status: 404, title: 'Não encontrado' });
  });

  it('erro de validação devolve 400 com os campos', async () => {
    const response = await ctx.app.inject({
      method: 'POST',
      url: '/_test/validation',
      payload: { name: '', age: 'x' },
    });
    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body).toMatchObject({ status: 400, title: 'Dados inválidos' });
    expect(body.errors.map((e: { field: string }) => e.field).sort()).toEqual(['age', 'name']);
  });

  it('erro 4xx conhecido mantém a mensagem', async () => {
    const response = await ctx.app.inject({ method: 'GET', url: '/_test/conflict' });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ status: 409, detail: 'Esse registro já existe.' });
  });

  it('erro inesperado devolve 500 sem vazar detalhes', async () => {
    const response = await ctx.app.inject({ method: 'GET', url: '/_test/crash' });
    expect(response.statusCode).toBe(500);
    expect(response.body).not.toContain('detalhe interno');
  });

  it('limita requisições em excesso com 429 em problem+json', async () => {
    let last;
    for (let i = 0; i < 101; i++) {
      last = await ctx.app.inject({
        method: 'GET',
        url: '/_test/conflict',
        remoteAddress: '10.9.9.9',
      });
    }
    expect(last?.statusCode).toBe(429);
    expect(last?.json()).toMatchObject({ status: 429, title: 'Muitas tentativas' });
    expect(last?.json().detail).toBe('Muitas tentativas, tenta de novo em 1 minuto.');
    expect(last?.headers['content-type']).toContain('application/problem+json');
  });

  it('CORS libera todos os métodos usados pelo app web (preflight)', async () => {
    const origin = testConfig().corsOrigins[0]!;
    for (const method of ['PUT', 'PATCH', 'DELETE']) {
      const response = await ctx.app.inject({
        method: 'OPTIONS',
        url: '/api/v1/profile',
        headers: { origin, 'access-control-request-method': method },
      });
      expect(response.statusCode).toBe(204);
      expect(response.headers['access-control-allow-methods']).toContain(method);
      expect(response.headers['access-control-allow-origin']).toBe(origin);
    }
  });

  it('envia cabeçalhos de segurança (helmet)', async () => {
    const response = await ctx.app.inject({ method: 'GET', url: '/health' });
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });

  it('documenta as rotas em OpenAPI e não expõe /docs fora do desenvolvimento', async () => {
    await ctx.app.ready();
    const spec = ctx.app.swagger() as { paths: Record<string, unknown> };
    expect(spec.paths['/health']).toBeDefined();
    const docs = await ctx.app.inject({ method: 'GET', url: '/docs' });
    expect(docs.statusCode).toBe(404);
  });
});

describe('aplicação com o banco fora do ar', () => {
  it('GET /health devolve 503', async () => {
    const database = createDatabase('postgres://x:y@127.0.0.1:1/nada', { max: 1 });
    const app = await buildApp({
      config: { ...testConfig(), env: 'test', databaseUrl: 'postgres://x:y@127.0.0.1:1/nada' },
      database,
      logger: false,
    });
    const response = await app.inject({ method: 'GET', url: '/health' });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ status: 'error', db: 'error' });
    await app.close();
    await database.close();
  });

  it('em desenvolvimento expõe a documentação em /docs', async () => {
    const database = createDatabase('postgres://x:y@127.0.0.1:1/nada', { max: 1 });
    const app = await buildApp({
      config: {
        ...testConfig(),
        env: 'development',
        databaseUrl: 'postgres://x:y@127.0.0.1:1/nada',
      },
      database,
    });
    const response = await app.inject({ method: 'GET', url: '/docs/' });
    expect(response.statusCode).toBe(200);
    await app.close();
    await database.close();
  });
});

describe('retryText', () => {
  it('fala em segundos ou minutos', () => {
    expect(retryText(30_000)).toBe('30 segundos');
    expect(retryText(60_000)).toBe('1 minuto');
    expect(retryText(14 * 60_000 + 1)).toBe('15 minutos');
  });
});

describe('logSafeUrl', () => {
  it('oculta o texto buscado e mantém o resto', () => {
    expect(logSafeUrl('/api/v1/foods?scope=all&q=tapioca+recheada&page=1')).toBe(
      '/api/v1/foods?scope=all&q=[oculto]&page=1',
    );
    expect(logSafeUrl('/api/v1/foods?category=fruits')).toBe('/api/v1/foods?category=fruits');
    expect(logSafeUrl('/api/v1/me')).toBe('/api/v1/me');
  });
});
