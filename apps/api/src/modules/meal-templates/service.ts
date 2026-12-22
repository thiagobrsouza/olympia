// Refeições e lanches padrão (H10): listas de alimentos com quantidades, registradas de uma vez.
import {
  nutrientsFor,
  sumNutrients,
  type FoodUnit,
  type LogMealTemplateInput,
  type MealTemplateInput,
  type Nutrients,
} from '@olympia/shared';
import { and, asc, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import type { Database } from '../../db/client.ts';
import { foods, mealTemplateItems, mealTemplates } from '../../db/schema.ts';
import type { DiaryService, FoodLogView } from '../diary/service.ts';

export interface MealTemplateItemView {
  id: string;
  foodId: string | null;
  foodName: string;
  quantity: number;
  unit: FoodUnit | null;
  /** O alimento foi excluído: o item precisa de revisão antes de registrar. */
  removed: boolean;
  nutrients: Nutrients | null;
}

export interface MealTemplateView {
  id: string;
  name: string;
  items: MealTemplateItemView[];
  totals: Nutrients;
  needsReview: boolean;
}

export type LogResult =
  | { status: 'ok'; foodLogs: FoodLogView[] }
  | { status: 'not_found' }
  | { status: 'food_removed' }
  | { status: 'ids_mismatch' };

export function createMealTemplatesService({
  database,
  diary,
}: {
  database: Database;
  diary: DiaryService;
}) {
  const { db } = database;

  /** Monta as refeições com os valores atuais dos alimentos. */
  async function load(userId: string, id?: string): Promise<MealTemplateView[]> {
    const templates = await db
      .select()
      .from(mealTemplates)
      .where(
        id
          ? and(eq(mealTemplates.userId, userId), eq(mealTemplates.id, id))
          : eq(mealTemplates.userId, userId),
      )
      .orderBy(desc(mealTemplates.updatedAt), asc(mealTemplates.id));
    if (templates.length === 0) return [];
    const rows = await db
      .select({ item: mealTemplateItems, food: foods })
      .from(mealTemplateItems)
      .leftJoin(foods, eq(foods.id, mealTemplateItems.foodId))
      .where(
        inArray(
          mealTemplateItems.mealTemplateId,
          templates.map((template) => template.id),
        ),
      )
      .orderBy(asc(mealTemplateItems.position));
    return templates.map((template) => {
      const items = rows
        .filter(({ item }) => item.mealTemplateId === template.id)
        .map(({ item, food }): MealTemplateItemView => ({
          id: item.id,
          foodId: item.foodId,
          foodName: food?.name ?? item.foodName,
          quantity: item.quantity,
          unit: (food?.unit as FoodUnit | undefined) ?? null,
          removed: !food,
          nutrients: food ? nutrientsFor(food, item.quantity) : null,
        }));
      return {
        id: template.id,
        name: template.name,
        items,
        totals: sumNutrients(items.flatMap((item) => (item.nutrients ? [item.nutrients] : []))),
        needsReview: items.some((item) => item.removed),
      };
    });
  }

  /** Alimentos que a pessoa pode usar (oficiais ou dela), por ID. */
  async function usableFoods(userId: string, ids: string[]) {
    const rows = await db
      .select({ id: foods.id, name: foods.name })
      .from(foods)
      .where(and(inArray(foods.id, ids), or(isNull(foods.ownerId), eq(foods.ownerId, userId))));
    return new Map(rows.map((row) => [row.id, row.name]));
  }

  async function writeItems(
    tx: Pick<Database['db'], 'insert'>,
    templateId: string,
    input: MealTemplateInput,
    names: Map<string, string>,
  ) {
    await tx.insert(mealTemplateItems).values(
      input.items.map((item, position) => ({
        mealTemplateId: templateId,
        foodId: item.foodId,
        foodName: names.get(item.foodId)!,
        quantity: item.quantity,
        position,
      })),
    );
  }

  return {
    list: (userId: string) => load(userId),

    async get(userId: string, id: string) {
      const [template] = await load(userId, id);
      return template ?? null;
    },

    async create(userId: string, input: MealTemplateInput) {
      const names = await usableFoods(
        userId,
        input.items.map((item) => item.foodId),
      );
      if (input.items.some((item) => !names.has(item.foodId))) return 'food_not_found' as const;
      const id = await db.transaction(async (tx) => {
        const [template] = await tx
          .insert(mealTemplates)
          .values({ userId, name: input.name })
          .returning({ id: mealTemplates.id });
        await writeItems(tx, template!.id, input, names);
        return template!.id;
      });
      return (await this.get(userId, id))!;
    },

    /** Substitui nome e itens. */
    async update(userId: string, id: string, input: MealTemplateInput) {
      const names = await usableFoods(
        userId,
        input.items.map((item) => item.foodId),
      );
      if (input.items.some((item) => !names.has(item.foodId))) return 'food_not_found' as const;
      const updated = await db.transaction(async (tx) => {
        const rows = await tx
          .update(mealTemplates)
          .set({ name: input.name, updatedAt: new Date() })
          .where(and(eq(mealTemplates.id, id), eq(mealTemplates.userId, userId)))
          .returning({ id: mealTemplates.id });
        if (rows.length === 0) return false;
        await tx.delete(mealTemplateItems).where(eq(mealTemplateItems.mealTemplateId, id));
        await writeItems(tx, id, input, names);
        return true;
      });
      return updated ? (await this.get(userId, id))! : ('not_found' as const);
    },

    async remove(userId: string, id: string) {
      const deleted = await db
        .delete(mealTemplates)
        .where(and(eq(mealTemplates.id, id), eq(mealTemplates.userId, userId)))
        .returning({ id: mealTemplates.id });
      return deleted.length > 0;
    },

    /**
     * Registra todos os itens de uma vez (H10). Cada item vira um consumo editável, com o ID
     * que o app gerou: repetir o envio não duplica. Item com alimento removido → revisão.
     */
    async log(userId: string, id: string, input: LogMealTemplateInput): Promise<LogResult> {
      const template = await this.get(userId, id);
      if (!template) return { status: 'not_found' };
      if (template.needsReview) return { status: 'food_removed' };
      if (input.ids.length !== template.items.length) return { status: 'ids_mismatch' };
      const foodLogs: FoodLogView[] = [];
      for (const [index, item] of template.items.entries()) {
        const result = await diary.putFoodLog(userId, input.ids[index]!, {
          date: input.date,
          meal: input.meal,
          foodId: item.foodId!,
          quantity: item.quantity,
        });
        if (result === 'food_not_found') return { status: 'food_removed' };
        if (result.status === 'not_found') return { status: 'not_found' };
        foodLogs.push(result.value);
      }
      return { status: 'ok', foodLogs };
    },
  };
}

export type MealTemplatesService = ReturnType<typeof createMealTemplatesService>;
