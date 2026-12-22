import { buildApp } from '../src/app.ts';
import { createDatabase } from '../src/db/client.ts';
import { baseConfig, withDatabase, workerDatabaseName } from './database.ts';

/** Configuração de teste apontando para o banco exclusivo deste worker. */
export function testConfig() {
  const config = baseConfig();
  const databaseUrl = withDatabase(
    config.databaseUrl,
    workerDatabaseName(process.env.VITEST_POOL_ID ?? '1'),
  );
  return { ...config, env: 'test' as const, databaseUrl };
}

/** Sobe a aplicação com banco real (sem abrir porta); use app.inject() nos testes. */
export async function createTestApp() {
  const config = testConfig();
  const database = createDatabase(config.databaseUrl, { max: 2 });
  const app = await buildApp({ config, database, logger: false });
  return {
    app,
    database,
    async close() {
      await app.close();
      await database.close();
    },
  };
}
