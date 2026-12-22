import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bearer, createTestApp, createUser, type TestContext } from './helpers.ts';
import { expectIsolated, uncoveredRoutes, type IsolationCase } from './isolation.ts';

/** Registro de recursos com rotas /:id. Cada funcionalidade nova com :id entra aqui. */
const ISOLATION_CASES: IsolationCase[] = [];

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());

describe('isolamento por usuário (ADR-008/009)', () => {
  it('toda rota com :id está coberta por um caso de isolamento', () => {
    expect(uncoveredRoutes(ctx, ISOLATION_CASES)).toEqual([]);
  });

  it.each(ISOLATION_CASES.map((c) => [c.resource, c] as const))(
    '%s: outra pessoa recebe 404',
    async (_name, isolationCase) => {
      await expectIsolated(ctx, isolationCase);
    },
  );

  it('GET /me devolve só os dados de quem está logado', async () => {
    const ana = await createUser(ctx);
    const bia = await createUser(ctx);
    const response = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: bearer(bia.accessToken),
    });
    expect(response.json().id).toBe(bia.id);
    expect(response.body).not.toContain(ana.email);
  });

  it('sair com o refresh token de outra pessoa não encerra a sessão dela', async () => {
    const ana = await createUser(ctx);
    const bia = await createUser(ctx);
    const logout = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: bearer(bia.accessToken),
      payload: { refreshToken: ana.refreshToken },
    });
    expect(logout.statusCode).toBe(204);
    const refresh = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: ana.refreshToken },
    });
    expect(refresh.statusCode).toBe(200);
  });
});

describe('helper de isolamento', () => {
  it('acusa rota com :id sem caso e valida um recurso de exemplo', async () => {
    const local = await createTestApp();
    // Rota de exemplo que respeita a posse do recurso: só a dona vê.
    const owners = new Map<string, string>();
    local.app.get('/_test/notes/:id', async (request, reply) => {
      const { id } = request.params as { id: string };
      const header = request.headers.authorization ?? '';
      const userId = await (async () => {
        const me = await local.app.inject({
          method: 'GET',
          url: '/api/v1/me',
          headers: { authorization: header },
        });
        return me.statusCode === 200 ? (me.json().id as string) : null;
      })();
      if (!userId || owners.get(id) !== userId) return reply.code(404).send();
      return { id };
    });
    const exampleCase: IsolationCase = {
      resource: 'nota de exemplo',
      create: async (_ctx, owner) => {
        const id = crypto.randomUUID();
        owners.set(id, owner.id);
        return id;
      },
      routes: [{ method: 'GET', url: '/_test/notes/:id' }],
    };
    expect(uncoveredRoutes(local, [])).toEqual(['GET /_test/notes/:id']);
    expect(uncoveredRoutes(local, [exampleCase])).toEqual([]);
    await expectIsolated(local, exampleCase);
    await local.close();
  });
});
