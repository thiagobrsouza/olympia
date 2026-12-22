import { describe, expect, it } from 'vitest';
import { withDatabase } from '../../test/database.ts';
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

describe('migrações do zero', () => {
  it('aplicam num banco vazio, desfazem e reaplicam (tabelas de conta, cascata e restrições)', async () => {
    const { databaseUrl } = testConfig();
    const name = `olympia_test_fresh_${process.env.VITEST_POOL_ID ?? '1'}`;
    const admin = createDatabase(databaseUrl, { max: 1 });
    await admin.sql.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await admin.sql.unsafe(`CREATE DATABASE "${name}"`);
    const freshUrl = withDatabase(databaseUrl, name);
    const fresh = createDatabase(freshUrl, { max: 1 });
    const tables = async () =>
      (
        await fresh.sql<{ table_name: string }[]>`
          select table_name from information_schema.tables
          where table_schema = 'public' order by table_name`
      ).map((row) => row.table_name);

    try {
      await runMigrations(freshUrl);
      expect(await tables()).toEqual([
        'check_ins',
        'consents',
        'email_tokens',
        'exercises',
        'food_logs',
        'foods',
        'meal_template_items',
        'meal_templates',
        'profiles',
        'refresh_tokens',
        'users',
        'water_logs',
        'workout_exercises',
        'workout_sets',
        'workouts',
      ]);

      // E-mail sem diferenciar maiúsculas, aceites só dos tipos previstos e cascata na exclusão.
      const [user] = await fresh.sql<{ id: string }[]>`
        insert into users (email, name) values ('Ana@Exemplo.com', 'Ana') returning id`;
      await expect(
        fresh.sql`insert into users (email, name) values ('ana@exemplo.com', 'Outra')`,
      ).rejects.toThrow(/users_email_unique/);
      await expect(
        fresh.sql`insert into consents (user_id, kind, version) values (${user!.id}, 'marketing', '1')`,
      ).rejects.toThrow(/consents_kind_check/);
      await fresh.sql`insert into consents (user_id, kind, version) values (${user!.id}, 'terms', '1')`;
      await fresh.sql`delete from users where id = ${user!.id}`;
      expect((await fresh.sql`select * from consents`).length).toBe(0);

      // Desfaz tudo e aplica de novo do zero.
      await fresh.sql.unsafe(
        'DROP SCHEMA public CASCADE; DROP SCHEMA drizzle CASCADE; CREATE SCHEMA public;',
      );
      expect(await tables()).toEqual([]);
      await runMigrations(freshUrl);
      expect(await tables()).toHaveLength(15);
    } finally {
      await fresh.close();
      await admin.sql.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.close();
    }
  });
});
