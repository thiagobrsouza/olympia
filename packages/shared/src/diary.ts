// Diário (H09, H10, H11, H12): consumo de alimentos, água e refeições padrão.
import { z } from 'zod';
import { todayInSaoPaulo } from './energy.ts';
import { isoDateSchema } from './profile.ts';

/** Refeições do dia, na ordem em que aparecem. */
export const MEALS = ['breakfast', 'lunch', 'snack', 'dinner', 'supper'] as const;
export type Meal = (typeof MEALS)[number];

/** Limites por registro (H09: até 5.000 g; H11: até 5.000 ml). */
export const MAX_FOOD_QUANTITY = 5000;
export const MAX_WATER_ML = 5000;
export const WATER_SHORTCUTS_ML = [200, 300, 500] as const;
export const MEAL_TEMPLATE_NAME_MAX = 80;
export const MEAL_TEMPLATE_MAX_ITEMS = 30;

/** Data do diário: válida e nunca depois de hoje (fuso de São Paulo). */
export const diaryDateSchema = isoDateSchema.refine((value) => value <= todayInSaoPaulo(), {
  error: 'Escolha hoje ou um dia anterior.',
});

export const mealSchema = z.enum(MEALS, { error: 'Escolha a refeição.' });

/** Quantidade em g ou ml (porções são convertidas no app). */
export const quantitySchema = z
  .number({ error: 'Informe a quantidade.' })
  .positive({ error: 'Use uma quantidade maior que zero.' })
  .max(MAX_FOOD_QUANTITY, { error: 'Use no máximo 5.000.' });

export const foodLogInputSchema = z.object({
  date: diaryDateSchema,
  meal: mealSchema,
  /** null: manter a cópia de um registro cujo alimento foi excluído (só para editar). */
  foodId: z.uuid({ error: 'Escolha um alimento.' }).nullable(),
  quantity: quantitySchema,
});
export type FoodLogInput = z.infer<typeof foodLogInputSchema>;

export const waterLogInputSchema = z.object({
  date: diaryDateSchema,
  amountMl: z
    .number({ error: 'Informe a quantidade.' })
    .int({ error: 'Use um número inteiro.' })
    .positive({ error: 'Use uma quantidade maior que zero.' })
    .max(MAX_WATER_ML, { error: 'Use no máximo 5.000 ml.' }),
});
export type WaterLogInput = z.infer<typeof waterLogInputSchema>;

export const mealTemplateInputSchema = z.object({
  name: z
    .string({ error: 'Informe o nome.' })
    .trim()
    .min(1, { error: 'Informe o nome.' })
    .max(MEAL_TEMPLATE_NAME_MAX, { error: `Use até ${MEAL_TEMPLATE_NAME_MAX} caracteres.` }),
  items: z
    .array(
      z.object({ foodId: z.uuid({ error: 'Escolha um alimento.' }), quantity: quantitySchema }),
      {
        error: 'Adicione pelo menos um alimento.',
      },
    )
    .min(1, { error: 'Adicione pelo menos um alimento.' })
    .max(MEAL_TEMPLATE_MAX_ITEMS, { error: `Use até ${MEAL_TEMPLATE_MAX_ITEMS} alimentos.` }),
});
export type MealTemplateInput = z.infer<typeof mealTemplateInputSchema>;

/** Registrar uma refeição padrão: um ID gerado no app para cada item (idempotência). */
export const logMealTemplateSchema = z.object({
  date: diaryDateSchema,
  meal: mealSchema,
  ids: z.array(z.uuid()).min(1).max(MEAL_TEMPLATE_MAX_ITEMS),
});
export type LogMealTemplateInput = z.infer<typeof logMealTemplateSchema>;

export interface Nutrients {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/** Nutrientes de uma quantidade (g ou ml) a partir dos valores por 100. */
export function nutrientsFor(
  food: {
    kcal100: number;
    protein100: number;
    carbs100: number;
    fat100: number;
    fiber100: number | null;
  },
  quantity: number,
): Nutrients {
  const factor = quantity / 100;
  return {
    kcal: round2(food.kcal100 * factor),
    proteinG: round2(food.protein100 * factor),
    carbsG: round2(food.carbs100 * factor),
    fatG: round2(food.fat100 * factor),
    fiberG: food.fiber100 === null ? null : round2(food.fiber100 * factor),
  };
}

/** Soma de nutrientes (fibra ausente conta como 0). */
export function sumNutrients(items: Nutrients[]): Nutrients {
  const total = items.reduce(
    (sum, item) => ({
      kcal: sum.kcal + item.kcal,
      proteinG: sum.proteinG + item.proteinG,
      carbsG: sum.carbsG + item.carbsG,
      fatG: sum.fatG + item.fatG,
      fiberG: (sum.fiberG ?? 0) + (item.fiberG ?? 0),
    }),
    { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 } as Nutrients,
  );
  return {
    kcal: round2(total.kcal),
    proteinG: round2(total.proteinG),
    carbsG: round2(total.carbsG),
    fatG: round2(total.fatG),
    fiberG: round2(total.fiberG ?? 0),
  };
}

/** Saldo do dia (H12): meta + gasto em treinos − consumido. */
export const balanceKcal = (targetKcal: number, burnedKcal: number, consumedKcal: number) =>
  Math.round(targetKcal + burnedKcal - consumedKcal);

/** Dia anterior / seguinte de uma data ISO (sem fuso: aritmética de calendário). */
export function shiftDate(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
