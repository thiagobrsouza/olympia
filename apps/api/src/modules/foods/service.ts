// Alimentos (H07, H08): catálogo oficial TACO (somente leitura) e alimentos próprios.
import {
  hasMacroMismatch,
  normalizeSearch,
  type FoodCategory,
  type FoodInput,
  type FoodPatch,
  type FoodScope,
  type FoodUnit,
} from '@olympia/shared';
import { and, asc, count, eq, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../../db/client.ts';
import { foods } from '../../db/schema.ts';

export interface FoodView {
  id: string;
  name: string;
  category: FoodCategory | null;
  source: 'taco' | 'user';
  sourceCode: string | null;
  mine: boolean;
  unit: FoodUnit;
  servingSize: number;
  kcal100: number;
  protein100: number;
  carbs100: number;
  fat100: number;
  fiber100: number | null;
}

export interface FoodQuery {
  q?: string;
  category?: FoodCategory;
  scope: FoodScope;
  page: number;
  pageSize: number;
}

export type WriteResult = FoodView | 'not_found' | 'official' | 'macro_mismatch';

type Row = typeof foods.$inferSelect;

const toView = (row: Row, userId: string): FoodView => ({
  id: row.id,
  name: row.name,
  category: row.category as FoodCategory | null,
  source: row.source as 'taco' | 'user',
  sourceCode: row.sourceCode,
  mine: row.ownerId === userId,
  unit: row.unit as FoodUnit,
  servingSize: row.servingSize,
  kcal100: row.kcal100,
  protein100: row.protein100,
  carbs100: row.carbs100,
  fat100: row.fat100,
  fiber100: row.fiber100,
});

/** Escapa curingas do LIKE (% e _) no texto digitado. */
const likeEscape = (text: string) => text.replace(/[\\%_]/g, (char) => `\\${char}`);

export function createFoodsService({ database }: { database: Database }) {
  const { db } = database;

  /** O que a pessoa pode ver: oficiais + os próprios (nunca os de outra pessoa). */
  const visibleTo = (userId: string, scope: FoodScope): SQL => {
    if (scope === 'official') return eq(foods.source, 'taco');
    if (scope === 'mine') return eq(foods.ownerId, userId);
    return or(isNull(foods.ownerId), eq(foods.ownerId, userId))!;
  };

  async function findVisible(userId: string, id: string) {
    const [row] = await db
      .select()
      .from(foods)
      .where(and(eq(foods.id, id), visibleTo(userId, 'all')))
      .limit(1);
    return row;
  }

  /** Alimento próprio da pessoa; oficial → 'official'; de outra pessoa ou inexistente → undefined. */
  async function findWritable(userId: string, id: string): Promise<Row | 'official' | undefined> {
    const row = await findVisible(userId, id);
    if (!row) return undefined;
    return row.source === 'taco' ? 'official' : row;
  }

  return {
    /** Busca sem acento (cada palavra precisa aparecer), por categoria e escopo, paginada. */
    async search(userId: string, query: FoodQuery) {
      const words = normalizeSearch(query.q ?? '')
        .split(' ')
        .filter(Boolean);
      const conditions = [
        visibleTo(userId, query.scope),
        ...(query.category ? [eq(foods.category, query.category)] : []),
        ...words.map((word) => sql`${foods.searchName} like ${`%${likeEscape(word)}%`}`),
      ];
      const where = and(...conditions);
      const first = words[0];
      // Quem começa com a primeira palavra vem antes (ex.: "arroz" antes de "feijão com arroz").
      const order = [
        ...(first
          ? [sql`case when ${foods.searchName} like ${`${likeEscape(first)}%`} then 0 else 1 end`]
          : []),
        asc(foods.searchName),
        asc(foods.id),
      ];
      const [rows, [total]] = await Promise.all([
        db
          .select()
          .from(foods)
          .where(where)
          .orderBy(...order)
          .limit(query.pageSize)
          .offset((query.page - 1) * query.pageSize),
        db.select({ value: count() }).from(foods).where(where),
      ]);
      return {
        items: rows.map((row) => toView(row, userId)),
        page: query.page,
        pageSize: query.pageSize,
        total: total!.value,
      };
    },

    async get(userId: string, id: string): Promise<FoodView | null> {
      const row = await findVisible(userId, id);
      return row ? toView(row, userId) : null;
    },

    async create(userId: string, input: FoodInput): Promise<FoodView | 'macro_mismatch'> {
      if (hasMacroMismatch(input) && !input.confirmMacroMismatch) return 'macro_mismatch';
      const [row] = await db
        .insert(foods)
        .values({
          ownerId: userId,
          source: 'user',
          name: input.name,
          searchName: normalizeSearch(input.name),
          unit: input.unit,
          servingSize: input.servingSize,
          kcal100: input.kcal100,
          protein100: input.protein100,
          carbs100: input.carbs100,
          fat100: input.fat100,
          fiber100: input.fiber100 ?? null,
        })
        .returning();
      return toView(row!, userId);
    },

    async update(userId: string, id: string, patch: FoodPatch): Promise<WriteResult> {
      const current = await findWritable(userId, id);
      if (!current) return 'not_found';
      if (current === 'official') return 'official';
      const next = {
        name: patch.name ?? current.name,
        unit: patch.unit ?? (current.unit as FoodUnit),
        servingSize: patch.servingSize ?? current.servingSize,
        kcal100: patch.kcal100 ?? current.kcal100,
        protein100: patch.protein100 ?? current.protein100,
        carbs100: patch.carbs100 ?? current.carbs100,
        fat100: patch.fat100 ?? current.fat100,
        fiber100: patch.fiber100 === undefined ? current.fiber100 : patch.fiber100,
      };
      if (hasMacroMismatch(next) && !patch.confirmMacroMismatch) return 'macro_mismatch';
      const [row] = await db
        .update(foods)
        .set({ ...next, searchName: normalizeSearch(next.name), updatedAt: new Date() })
        .where(and(eq(foods.id, id), eq(foods.ownerId, userId)))
        .returning();
      return toView(row!, userId);
    },

    /** Exclui um alimento próprio. Registros já feitos guardam cópia dos valores (H08). */
    async remove(userId: string, id: string): Promise<'ok' | 'not_found' | 'official'> {
      const current = await findWritable(userId, id);
      if (!current) return 'not_found';
      if (current === 'official') return 'official';
      await db.delete(foods).where(and(eq(foods.id, id), eq(foods.ownerId, userId)));
      return 'ok';
    },
  };
}

export type FoodsService = ReturnType<typeof createFoodsService>;
