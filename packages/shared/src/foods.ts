// Alimentos (H07, H08): categorias do catálogo oficial e validação dos alimentos próprios.
import { z } from 'zod';

export const FOOD_CATEGORIES = [
  'fruits',
  'tubers_grains',
  'prepared_carbs',
  'proteins_eggs',
  'dairy',
] as const;
export type FoodCategory = (typeof FOOD_CATEGORIES)[number];

export const FOOD_UNITS = ['g', 'ml'] as const;
export type FoodUnit = (typeof FOOD_UNITS)[number];

/** Texto para busca: minúsculo, sem acento e com espaços normalizados. */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export const FOOD_SCOPES = ['all', 'official', 'mine'] as const;
export type FoodScope = (typeof FOOD_SCOPES)[number];

/** Limites técnicos (barram erro de digitação; 100 g de gordura pura têm ~900 kcal). */
export const FOOD_LIMITS = { kcal: 1000, grams: 200, servingSize: 5000, name: 120 } as const;

const amount = (max: number) =>
  z
    .number({ error: 'Informe um número.' })
    .min(0, { error: 'Use um valor que não seja negativo.' })
    .max(max, { error: `Use no máximo ${max.toLocaleString('pt-BR')}.` });

/** Alimento próprio (H08): valores por 100 g ou 100 ml; fibra opcional. */
export const foodInputSchema = z.object({
  name: z
    .string({ error: 'Informe o nome.' })
    .trim()
    .min(1, { error: 'Informe o nome.' })
    .max(FOOD_LIMITS.name, { error: `Use até ${FOOD_LIMITS.name} caracteres.` }),
  unit: z.enum(FOOD_UNITS, { error: 'Escolha g ou ml.' }),
  servingSize: amount(FOOD_LIMITS.servingSize).positive({ error: 'Use um valor maior que zero.' }),
  kcal100: amount(FOOD_LIMITS.kcal),
  protein100: amount(FOOD_LIMITS.grams),
  carbs100: amount(FOOD_LIMITS.grams),
  fat100: amount(FOOD_LIMITS.grams),
  fiber100: amount(FOOD_LIMITS.grams).nullish(),
  confirmMacroMismatch: z.boolean().optional(),
});
export type FoodInput = z.infer<typeof foodInputSchema>;

/** Alteração parcial de um alimento próprio. */
export const foodPatchSchema = foodInputSchema.partial();
export type FoodPatch = z.infer<typeof foodPatchSchema>;

/** Tolerância das calorias vindas dos macros sobre as calorias informadas (rótulos arredondam). */
export const MACRO_KCAL_TOLERANCE = 0.2;

/** Calorias que os macros somam: 4·proteína + 4·carboidrato + 9·gordura. */
export const kcalFromMacros = (food: { protein100: number; carbs100: number; fat100: number }) =>
  4 * food.protein100 + 4 * food.carbs100 + 9 * food.fat100;

/** Macros somam mais calorias que o razoável: mais que kcal + 20% (H08). */
export const hasMacroMismatch = (food: {
  kcal100: number;
  protein100: number;
  carbs100: number;
  fat100: number;
}) => kcalFromMacros(food) > food.kcal100 * (1 + MACRO_KCAL_TOLERANCE);
