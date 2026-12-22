// Isolamento por usuário (ADR-008/009): ninguém lê nem altera dados de outra pessoa.
// Como usar numa funcionalidade nova com rotas /recurso/:id:
//   1. Adicione um caso em ISOLATION_CASES (test/isolation.test.ts) dizendo como criar o recurso.
//   2. O teste cria o recurso com a dona, tenta cada rota com outra pessoa e exige 404
//      (sem revelar que o recurso existe); a dona continua recebendo algo diferente de 404.
//   3. Uma rota com :id que não esteja em nenhum caso faz o teste falhar.
import { expect } from 'vitest';
import { bearer, createUser, type TestContext } from './helpers.ts';

export type TestUser = Awaited<ReturnType<typeof createUser>>;

export interface IsolationCase {
  /** Nome do recurso, para a mensagem do teste. */
  resource: string;
  /** Cria o recurso para a dona e devolve o id. */
  create: (ctx: TestContext, owner: TestUser) => Promise<string>;
  /** Rotas com :id (ex.: { method: 'PATCH', url: '/api/v1/check-ins/:id', payload: {...} }). */
  routes: { method: 'GET' | 'PATCH' | 'PUT' | 'DELETE' | 'POST'; url: string; payload?: object }[];
}

/** Rotas registradas que recebem um id de recurso na URL. */
export const routesWithId = (ctx: TestContext) =>
  ctx.app.routeList
    .filter((route) => route.url.includes('/:') && route.method !== 'HEAD')
    .map((route) => `${route.method} ${route.url}`);

/** Rotas com :id que nenhum caso cobre. */
export const uncoveredRoutes = (ctx: TestContext, cases: IsolationCase[]) => {
  const covered = new Set(cases.flatMap((c) => c.routes.map((r) => `${r.method} ${r.url}`)));
  return routesWithId(ctx).filter((route) => !covered.has(route));
};

/** Prova que outra pessoa recebe 404 em todas as rotas do recurso. */
export async function expectIsolated(ctx: TestContext, isolationCase: IsolationCase) {
  const owner = await createUser(ctx);
  const intruder = await createUser(ctx);
  for (const route of isolationCase.routes) {
    // Cria de novo a cada rota: um DELETE da dona não pode atrapalhar as próximas.
    const id = await isolationCase.create(ctx, owner);
    const request = (user: TestUser) =>
      ctx.app.inject({
        method: route.method,
        url: route.url.replace(':id', id),
        headers: bearer(user.accessToken),
        ...(route.payload ? { payload: route.payload } : {}),
      });
    const label = `${isolationCase.resource}: ${route.method} ${route.url}`;
    expect((await request(intruder)).statusCode, `${label} (outra pessoa)`).toBe(404);
    expect((await request(owner)).statusCode, `${label} (dona)`).not.toBe(404);
  }
}
