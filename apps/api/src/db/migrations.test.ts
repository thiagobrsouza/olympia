import { describe, expect, it } from 'vitest';
import { testConfig } from '../../test/helpers.ts';
import { createDatabase } from './client.ts';
import { runMigrations } from './migrations.ts';

describe('runMigrations', () => {
  it('é idempotente: rodar de novo não falha nem duplica o histórico', async () => {
    const { databaseUrl } = testConfig();
    const database = createDatabase(databaseUrl, { max: 1 });
    const count = async () =>
      (await database.sql`select count(*)::int as n from drizzle.__drizzle_migrations`)[0]?.n;
    const before = await count();
    await runMigrations(databaseUrl);
    expect(await count()).toBe(before);
    expect(before).toBeGreaterThan(0);
    await database.close();
  });
});
