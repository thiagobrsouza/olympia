import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.ts';

/** Cria a conexão com o PostgreSQL. Todas as consultas do Drizzle são parametrizadas. */
export function createDatabase(url: string, { max = 10 }: { max?: number } = {}) {
  const sql = postgres(url, { max, onnotice: () => {}, connect_timeout: 5 });
  const db = drizzle(sql, { schema });
  return {
    sql,
    db,
    /** Verifica se o banco responde. */
    async ping(): Promise<boolean> {
      try {
        await sql`select 1`;
        return true;
      } catch {
        return false;
      }
    },
    close: () => sql.end({ timeout: 5 }),
  };
}

export type Database = ReturnType<typeof createDatabase>;
