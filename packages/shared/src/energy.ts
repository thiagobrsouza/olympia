// Cálculos de gasto energético, metas e macros (ADR-011). Funções puras, sem I/O.

export const BIOLOGICAL_SEXES = ['male', 'female'] as const;
export type BiologicalSex = (typeof BIOLOGICAL_SEXES)[number];

export const ACTIVITY_LEVELS = [
  'sedentary',
  'light',
  'moderate',
  'intense',
  'very_active',
] as const;
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number];

export const GOALS = ['lose', 'maintain', 'gain', 'recomp'] as const;
export type Goal = (typeof GOALS)[number];

/** Fator multiplicador da TMB por nível de atividade. */
export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  intense: 1.725,
  very_active: 1.9,
};

/** Ajuste da meta calórica sobre o gasto diário, por objetivo. */
export const GOAL_KCAL_ADJUSTMENT: Record<Goal, number> = {
  lose: -0.2,
  maintain: 0,
  gain: 0.1,
  recomp: -0.1,
};

/** Proteína em gramas por kg de peso, por objetivo. */
export const PROTEIN_G_PER_KG: Record<Goal, number> = {
  lose: 2.0,
  maintain: 1.6,
  gain: 1.8,
  recomp: 2.0,
};

export const FAT_SHARE_OF_KCAL = 0.25;
export const WATER_ML_PER_KG = 35;
const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 } as const;

export interface BmrInput {
  sex: BiologicalSex;
  ageYears: number;
  heightCm: number;
  weightKg: number;
}

/**
 * Taxa metabólica basal pela equação de Mifflin-St Jeor (kcal/dia).
 * Homens: 10·peso + 6,25·altura − 5·idade + 5; mulheres: mesmo cálculo com −161.
 */
export function calculateBmr({ sex, ageYears, heightCm, weightKg }: BmrInput): number {
  if (ageYears <= 0 || heightCm <= 0 || weightKg <= 0) {
    throw new RangeError('Idade, altura e peso precisam ser maiores que zero.');
  }
  const base = 10 * weightKg + 6.25 * heightCm - 5 * ageYears;
  return Math.round(base + (sex === 'male' ? 5 : -161));
}

/** Gasto energético diário (kcal) = TMB × fator de atividade. */
export function calculateTdee(bmr: number, activityLevel: ActivityLevel): number {
  return Math.round(bmr * ACTIVITY_FACTORS[activityLevel]);
}

export interface TargetsCalculationInput extends BmrInput {
  activityLevel: ActivityLevel;
  goal: Goal;
}

export interface DailyTargets {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  waterMl: number;
}

export interface CalculatedTargets extends DailyTargets {
  bmr: number;
  tdee: number;
}

/** Metas diárias automáticas. A meta calórica nunca fica abaixo da TMB. */
export function calculateTargets(input: TargetsCalculationInput): CalculatedTargets {
  const bmr = calculateBmr(input);
  const tdee = calculateTdee(bmr, input.activityLevel);
  const kcal = Math.max(bmr, Math.round(tdee * (1 + GOAL_KCAL_ADJUSTMENT[input.goal])));
  const proteinG = PROTEIN_G_PER_KG[input.goal] * input.weightKg;
  const fatKcal = kcal * FAT_SHARE_OF_KCAL;
  const carbsKcal = kcal - proteinG * KCAL_PER_G.protein - fatKcal;
  return {
    bmr,
    tdee,
    kcal,
    proteinG: Math.round(proteinG),
    fatG: Math.round(fatKcal / KCAL_PER_G.fat),
    carbsG: Math.max(0, Math.round(carbsKcal / KCAL_PER_G.carbs)),
    waterMl: Math.round(input.weightKg * WATER_ML_PER_KG),
  };
}

export interface WorkoutKcalInput {
  weightKg: number;
  durationMin: number;
  /** MET de cada exercício do treino; usa-se a média. */
  mets: readonly number[];
}

/** Gasto do treino: peso × horas × média dos MET (Compendium of Physical Activities). */
export function calculateWorkoutKcal({ weightKg, durationMin, mets }: WorkoutKcalInput): number {
  if (mets.length === 0 || durationMin <= 0) return 0;
  const averageMet = mets.reduce((sum, met) => sum + met, 0) / mets.length;
  return Math.round(weightKg * (durationMin / 60) * averageMet);
}

const APP_TIME_ZONE = 'America/Sao_Paulo';

/** Data de hoje (AAAA-MM-DD) no fuso de São Paulo. */
export function todayInSaoPaulo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Idade em anos completos numa data (ambas AAAA-MM-DD). */
export function ageOn(birthDate: string, today: string): number {
  const [by, bm, bd] = birthDate.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = today.split('-').map(Number) as [number, number, number];
  const hadBirthday = tm > bm || (tm === bm && td >= bd);
  return ty - by - (hadBirthday ? 0 : 1);
}

/** Dias entre duas datas AAAA-MM-DD (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export const CHECK_IN_INTERVAL_DAYS = 30;

/** Se o último check-in tem 30 dias ou mais (ADR-012). */
export function isCheckInDue(lastCheckInDate: string, today: string): boolean {
  return daysBetween(lastCheckInDate, today) >= CHECK_IN_INTERVAL_DAYS;
}
