// Bancos de teste no PostgreSQL do compose (ADR-029): um banco por worker do Vitest.
import { loadConfig, loadDotEnv } from '../src/config.ts';

export const TEST_WORKERS = 4;
export const TEMPLATE_DB = 'olympia_test_template';

export function baseConfig() {
  loadDotEnv();
  return loadConfig({ ...process.env, NODE_ENV: 'test' });
}

/** Troca o nome do banco numa URL de conexão. */
export function withDatabase(url: string, database: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

export const workerDatabaseName = (poolId: string | number) => `olympia_test_${poolId}`;
