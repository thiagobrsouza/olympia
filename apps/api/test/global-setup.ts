// Prepara os bancos de teste uma vez por execução: migra um template e clona um banco por worker.
import postgres from 'postgres';
import { runMigrations } from '../src/db/migrations.ts';
import {
  TEMPLATE_DB,
  TEST_WORKERS,
  baseConfig,
  withDatabase,
  workerDatabaseName,
} from './database.ts';

export default async function setup(): Promise<void> {
  const { databaseUrl } = baseConfig();
  const admin = postgres(databaseUrl, { max: 1, onnotice: () => {} });
  try {
    await admin`select 1`;
  } catch {
    await admin.end();
    throw new Error(
      'Banco de testes indisponível. Rode "run test" (sobe o banco automaticamente) ou "run dev".',
    );
  }
  try {
    const recreate = async (name: string, template?: string) => {
      await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.unsafe(`CREATE DATABASE "${name}"${template ? ` TEMPLATE "${template}"` : ''}`);
    };
    await recreate(TEMPLATE_DB);
    await runMigrations(withDatabase(databaseUrl, TEMPLATE_DB));
    for (let id = 1; id <= TEST_WORKERS; id++) {
      await recreate(workerDatabaseName(id), TEMPLATE_DB);
    }
  } finally {
    await admin.end();
  }
}
