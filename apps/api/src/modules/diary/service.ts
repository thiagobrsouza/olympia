// Diário (H09, H11, H12): consumo de alimentos, água e o painel do dia.
import {
  balanceKcal,
  MEALS,
  nutrientsFor,
  sumNutrients,
  type FoodLogInput,
  type FoodUnit,
  type Meal,
  type WaterLogInput,
} from '@olympia/shared';
import { and, asc, eq, isNull, or } from 'drizzle-orm';
import type { Database } from '../../db/client.ts';
import { foodLogs, foods, waterLogs } from '../../db/schema.ts';
import type { ProfileService, ProfileView } from '../profile/service.ts';
import type { TrainingService } from '../training/service.ts';

export interface FoodLogView {
  id: string;
  date: string;
  meal: Meal;
  foodId: string | null;
  foodName: string;
  unit: FoodUnit;
  quantity: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
}

export interface WaterLogView {
  id: string;
  date: string;
  amountMl: number;
  createdAt: string;
}

/** Resultado de um PUT idempotente: criado, atualizado ou recusado. */
export type PutResult<T> =
  { status: 'created'; value: T } | { status: 'updated'; value: T } | { status: 'not_found' };

type FoodLogRow = typeof foodLogs.$inferSelect;

const toFoodLogView = (row: FoodLogRow): FoodLogView => ({
  id: row.id,
  date: row.date,
  meal: row.meal as Meal,
  foodId: row.foodId,
  foodName: row.foodName,
  unit: row.unit as FoodUnit,
  quantity: row.quantity,
  kcal: row.kcal,
  proteinG: row.proteinG,
  carbsG: row.carbsG,
  fatG: row.fatG,
  fiberG: row.fiberG,
});

const toWaterView = (row: typeof waterLogs.$inferSelect): WaterLogView => ({
  id: row.id,
  date: row.date,
  amountMl: row.amountMl,
  createdAt: row.createdAt.toISOString(),
});

/** Escala os nutrientes copiados quando o alimento de origem já foi excluído. */
function rescale(row: FoodLogRow, quantity: number) {
  const factor = quantity / row.quantity;
  const scale = (value: number) => Math.round(value * factor * 100) / 100;
  return {
    kcal: scale(row.kcal),
    proteinG: scale(row.proteinG),
    carbsG: scale(row.carbsG),
    fatG: scale(row.fatG),
    fiberG: row.fiberG === null ? null : scale(row.fiberG),
  };
}

export function createDiaryService({
  database,
  profile,
  training,
}: {
  database: Database;
  profile: ProfileService;
  training: Pick<TrainingService, 'dayWorkouts'>;
}) {
  const { db } = database;

  /** Alimento que a pessoa pode usar: oficial ou dela. */
  async function usableFood(userId: string, foodId: string) {
    const [food] = await db
      .select()
      .from(foods)
      .where(and(eq(foods.id, foodId), or(isNull(foods.ownerId), eq(foods.ownerId, userId))))
      .limit(1);
    return food;
  }

  async function foodLogsOf(userId: string, date: string) {
    const rows = await db
      .select()
      .from(foodLogs)
      .where(and(eq(foodLogs.userId, userId), eq(foodLogs.date, date)))
      .orderBy(asc(foodLogs.createdAt), asc(foodLogs.id));
    return rows.map(toFoodLogView);
  }

  async function waterLogsOf(userId: string, date: string) {
    const rows = await db
      .select()
      .from(waterLogs)
      .where(and(eq(waterLogs.userId, userId), eq(waterLogs.date, date)))
      .orderBy(asc(waterLogs.createdAt), asc(waterLogs.id));
    const items = rows.map(toWaterView);
    return { items, totalMl: items.reduce((sum, item) => sum + item.amountMl, 0) };
  }

  return {
    foodLogsOf,
    waterLogsOf,

    /**
     * Cria ou atualiza um consumo pelo ID do app. Repetir o mesmo envio não duplica.
     * Se o alimento de origem foi excluído e não mudou, a nova quantidade escala a cópia.
     */
    async putFoodLog(
      userId: string,
      id: string,
      input: FoodLogInput,
    ): Promise<PutResult<FoodLogView> | 'food_not_found'> {
      const [current] = await db.select().from(foodLogs).where(eq(foodLogs.id, id)).limit(1);
      // ID de outra pessoa: não toca nem revela que existe.
      if (current && current.userId !== userId) return { status: 'not_found' };

      const food = input.foodId ? await usableFood(userId, input.foodId) : undefined;
      let copy;
      if (food) {
        copy = {
          foodId: food.id,
          foodName: food.name,
          unit: food.unit,
          ...nutrientsFor(food, input.quantity),
        };
      } else if (current && current.foodId === null) {
        // Alimento de origem excluído (H08): a cópia continua valendo e só muda a quantidade.
        copy = {
          foodId: null,
          foodName: current.foodName,
          unit: current.unit,
          ...rescale(current, input.quantity),
        };
      } else {
        return 'food_not_found';
      }

      const values = { date: input.date, meal: input.meal, quantity: input.quantity, ...copy };
      if (current) {
        const [row] = await db
          .update(foodLogs)
          .set({ ...values, updatedAt: new Date() })
          .where(and(eq(foodLogs.id, id), eq(foodLogs.userId, userId)))
          .returning();
        return { status: 'updated', value: toFoodLogView(row!) };
      }
      const [row] = await db
        .insert(foodLogs)
        .values({ id, userId, ...values })
        .onConflictDoNothing()
        .returning();
      if (!row) return this.putFoodLog(userId, id, input); // Corrida: outro envio criou antes.
      return { status: 'created', value: toFoodLogView(row) };
    },

    async deleteFoodLog(userId: string, id: string): Promise<boolean> {
      const deleted = await db
        .delete(foodLogs)
        .where(and(eq(foodLogs.id, id), eq(foodLogs.userId, userId)))
        .returning({ id: foodLogs.id });
      return deleted.length > 0;
    },

    async putWaterLog(
      userId: string,
      id: string,
      input: WaterLogInput,
    ): Promise<PutResult<WaterLogView>> {
      const [current] = await db.select().from(waterLogs).where(eq(waterLogs.id, id)).limit(1);
      if (current && current.userId !== userId) return { status: 'not_found' };
      const values = { date: input.date, amountMl: input.amountMl };
      if (current) {
        const [row] = await db
          .update(waterLogs)
          .set(values)
          .where(and(eq(waterLogs.id, id), eq(waterLogs.userId, userId)))
          .returning();
        return { status: 'updated', value: toWaterView(row!) };
      }
      const [row] = await db
        .insert(waterLogs)
        .values({ id, userId, ...values })
        .onConflictDoNothing()
        .returning();
      if (!row) return this.putWaterLog(userId, id, input); // Corrida: outro envio criou antes.
      return { status: 'created', value: toWaterView(row) };
    },

    async deleteWaterLog(userId: string, id: string): Promise<boolean> {
      const deleted = await db
        .delete(waterLogs)
        .where(and(eq(waterLogs.id, id), eq(waterLogs.userId, userId)))
        .returning({ id: waterLogs.id });
      return deleted.length > 0;
    },

    /** Painel do dia (H12): saldo = meta + gasto dos treinos − consumido. */
    async dashboard(userId: string, date: string) {
      const [view, logs, water, workouts] = await Promise.all([
        profile.get(userId),
        foodLogsOf(userId, date),
        waterLogsOf(userId, date),
        training.dayWorkouts(userId, date),
      ]);
      const targets: ProfileView['targets'] = view?.targets ?? null;
      const consumed = sumNutrients(logs);
      const burnedKcal = workouts.reduce((sum, workout) => sum + workout.kcalBurned, 0);
      const meals = Object.fromEntries(
        MEALS.map((meal) => [meal, logs.filter((log) => log.meal === meal)]),
      ) as Record<Meal, FoodLogView[]>;
      return {
        date,
        targets,
        consumed: {
          kcal: consumed.kcal,
          proteinG: consumed.proteinG,
          carbsG: consumed.carbsG,
          fatG: consumed.fatG,
        },
        burnedKcal,
        balanceKcal: targets ? balanceKcal(targets.kcal, burnedKcal, consumed.kcal) : null,
        water: { totalMl: water.totalMl, targetMl: targets?.waterMl ?? null, items: water.items },
        meals,
        workouts,
        checkInDue: view?.checkInDue ?? false,
      };
    },
  };
}

export type DiaryService = ReturnType<typeof createDiaryService>;
