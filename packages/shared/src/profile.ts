// Validações de perfil, metas e check-in (H05, H06, H15, H16).
import { z } from 'zod';
import { ACTIVITY_LEVELS, BIOLOGICAL_SEXES, GOALS, ageOn, todayInSaoPaulo } from './energy.ts';

export const MIN_AGE_YEARS = 18;
export const MAX_AGE_YEARS = 120;
export const HEIGHT_RANGE_CM = { min: 100, max: 250 } as const;
export const WEIGHT_RANGE_KG = { min: 30, max: 300 } as const;
export const MEASUREMENT_RANGE_CM = { min: 10, max: 300 } as const;
export const BODY_FAT_RANGE_PCT = { min: 2, max: 70 } as const;

export const ONBOARDING_STEPS = ['profile', 'goal', 'targets', 'done'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

const range = (min: number, max: number, unit: string) =>
  z
    .number({ error: 'Informe um número.' })
    .min(min, { error: `Use um valor entre ${min} e ${max} ${unit}.` })
    .max(max, { error: `Use um valor entre ${min} e ${max} ${unit}.` });

/** Data no formato AAAA-MM-DD que existe no calendário. */
export const isoDateSchema = z
  .string({ error: 'Informe a data.' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Use uma data válida.' })
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  }, 'Use uma data válida.');

export const birthDateSchema = isoDateSchema.refine((value) => {
  const age = ageOn(value, todayInSaoPaulo());
  return age >= MIN_AGE_YEARS && age <= MAX_AGE_YEARS;
}, `O Olympia é para quem tem de ${MIN_AGE_YEARS} a ${MAX_AGE_YEARS} anos.`);

export const heightSchema = range(HEIGHT_RANGE_CM.min, HEIGHT_RANGE_CM.max, 'cm').int({
  error: 'Use centímetros inteiros.',
});
export const weightSchema = range(WEIGHT_RANGE_KG.min, WEIGHT_RANGE_KG.max, 'kg');
export const activityLevelSchema = z.enum(ACTIVITY_LEVELS, {
  error: 'Escolha um nível de atividade.',
});
export const goalSchema = z.enum(GOALS, { error: 'Escolha um objetivo.' });
export const sexSchema = z.enum(BIOLOGICAL_SEXES, { error: 'Escolha uma opção.' });

const measurement = range(MEASUREMENT_RANGE_CM.min, MEASUREMENT_RANGE_CM.max, 'cm').optional();

/** Medidas corporais opcionais (H15). */
export const measurementsSchema = z.strictObject({
  waistCm: measurement,
  hipCm: measurement,
  chestCm: measurement,
  armCm: measurement,
  thighCm: measurement,
  calfCm: measurement,
  bodyFatPct: range(BODY_FAT_RANGE_PCT.min, BODY_FAT_RANGE_PCT.max, '%').optional(),
});
export type Measurements = z.infer<typeof measurementsSchema>;
export const MEASUREMENT_KEYS = Object.keys(measurementsSchema.shape) as (keyof Measurements)[];

/**
 * Meus dados (H05). O peso é obrigatório no primeiro preenchimento, quando vira o
 * primeiro check-in; depois o peso muda só por check-in (H16). O objetivo é o passo 2.
 */
export const profileInputSchema = z.object({
  sex: sexSchema,
  birthDate: birthDateSchema,
  heightCm: heightSchema,
  activityLevel: activityLevelSchema,
  weightKg: weightSchema.optional(),
  measurements: measurementsSchema.optional(),
  goal: goalSchema.optional(),
});
export type ProfileInput = z.infer<typeof profileInputSchema>;

/** Limites técnicos das metas manuais (evitam números absurdos por erro de digitação). */
export const TARGET_LIMITS = {
  kcal: 10_000,
  proteinG: 1_000,
  carbsG: 2_000,
  fatG: 1_000,
  waterMl: 20_000,
} as const;

const targetField = (max: number) =>
  z
    .number({ error: 'Informe um número.' })
    .int({ error: 'Use um número inteiro.' })
    .min(0, { error: 'Use um valor positivo.' })
    .max(max, { error: `Use no máximo ${max.toLocaleString('pt-BR')}.` });

/** Metas fixadas manualmente (H06). */
export const targetsInputSchema = z.object({
  kcal: targetField(TARGET_LIMITS.kcal).min(1, { error: 'Use um valor positivo.' }),
  proteinG: targetField(TARGET_LIMITS.proteinG),
  carbsG: targetField(TARGET_LIMITS.carbsG),
  fatG: targetField(TARGET_LIMITS.fatG),
  waterMl: targetField(TARGET_LIMITS.waterMl),
  confirmBelowBmr: z.boolean().optional(),
});
export type TargetsInput = z.infer<typeof targetsInputSchema>;

/** Data do check-in: hoje ou antes (fuso de São Paulo). */
const checkInDateSchema = isoDateSchema.refine((value) => value <= todayInSaoPaulo(), {
  error: 'Escolha hoje ou um dia anterior.',
});

/** Check-in (H15, H16): só o peso é obrigatório. */
export const checkInInputSchema = z.object({
  date: checkInDateSchema.optional(),
  weightKg: weightSchema,
  activityLevel: activityLevelSchema.optional(),
  measurements: measurementsSchema.optional(),
});
export type CheckInInput = z.infer<typeof checkInInputSchema>;

/** Editar um check-in (H16): campos parciais; medidas enviadas substituem as anteriores. */
export const checkInPatchSchema = z.object({
  date: checkInDateSchema.optional(),
  weightKg: weightSchema.optional(),
  activityLevel: activityLevelSchema.optional(),
  measurements: measurementsSchema.optional(),
});
export type CheckInPatch = z.infer<typeof checkInPatchSchema>;

/** Valores comparáveis de um check-in: peso e cada medida. */
export type CheckInMetric = 'weightKg' | keyof Measurements;
export const CHECK_IN_METRICS: CheckInMetric[] = ['weightKg', ...MEASUREMENT_KEYS];

export interface CheckInValues {
  weightKg: number;
  measurements: Measurements | null;
}

const metricOf = (values: CheckInValues, metric: CheckInMetric) =>
  metric === 'weightKg' ? values.weightKg : (values.measurements?.[metric] ?? null);

/**
 * Variação de cada valor em relação a outro check-in (H16), com 1 casa decimal.
 * Só aparece o que existe nos dois.
 */
export function checkInDeltas(
  current: CheckInValues,
  base: CheckInValues | null,
): Partial<Record<CheckInMetric, number>> {
  if (!base) return {};
  const deltas: Partial<Record<CheckInMetric, number>> = {};
  for (const metric of CHECK_IN_METRICS) {
    const now = metricOf(current, metric);
    const before = metricOf(base, metric);
    if (now !== null && now !== undefined && before !== null && before !== undefined) {
      deltas[metric] = Math.round((now - before) * 10) / 10;
    }
  }
  return deltas;
}
