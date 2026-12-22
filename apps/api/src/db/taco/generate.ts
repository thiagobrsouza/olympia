// Gera a migração de dados do catálogo TACO (drizzle/0004_taco_foods.sql) a partir da
// planilha versionada. Rode com: npm run taco:generate -w @olympia/api
import { normalizeSearch } from '@olympia/shared';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { catalogMigrationSql, parseTaco, selectCatalog } from './convert.ts';

export const TACO_FILE = fileURLToPath(
  new URL('../../../data/taco/Taco-4a-Edicao.xlsx', import.meta.url),
);
export const CATALOG_MIGRATION_FILE = fileURLToPath(
  new URL('../../../drizzle/0004_taco_foods.sql', import.meta.url),
);

/** Conteúdo esperado da migração do catálogo. */
export function buildCatalogMigration(file: Buffer = readFileSync(TACO_FILE)): string {
  return catalogMigrationSql(selectCatalog(parseTaco(file)), normalizeSearch);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const sql = buildCatalogMigration();
  writeFileSync(CATALOG_MIGRATION_FILE, sql);
  console.log(`Catálogo TACO gravado em ${CATALOG_MIGRATION_FILE}`);
}
