// Exercícios e treinos (H13, H14). MET do Compendium of Physical Activities, edição 2024
// para adultos (pacompendium.com), consultado em 22/12/2026 (ADR-034).
import { z } from 'zod';
import { diaryDateSchema } from './diary.ts';

export const EXERCISE_TYPES = ['strength', 'cardio', 'other'] as const;
export type ExerciseType = (typeof EXERCISE_TYPES)[number];

export const MIN_MET = 1;
export const MAX_MET = 20;
export const MAX_WORKOUT_MIN = 600;
export const EXERCISE_NAME_MAX = 80;
export const MAX_WORKOUT_EXERCISES = 30;
export const MAX_SETS = 50;

/** MET padrão por tipo (editável): musculação 02054, cardio 02000, outro 02064. */
export const DEFAULT_MET: Record<ExerciseType, number> = {
  strength: 3.5,
  cardio: 7.3,
  other: 3.8,
};

export interface ExerciseSuggestion {
  name: string;
  type: ExerciseType;
  met: number;
  /** Código da atividade no Compendium 2024. */
  compendiumCode: string;
}

/** Sugestões para a lista vazia (H13): nome, tipo e MET, sem dicas de treino. */
export const EXERCISE_SUGGESTIONS: readonly ExerciseSuggestion[] = [
  {
    name: 'Musculação (vários exercícios, 8 a 15 repetições)',
    type: 'strength',
    met: 3.5,
    compendiumCode: '02054',
  },
  { name: 'Agachamento e levantamento terra', type: 'strength', met: 5.0, compendiumCode: '02052' },
  {
    name: 'Calistenia (flexões, abdominais, barras), moderada',
    type: 'strength',
    met: 3.8,
    compendiumCode: '02022',
  },
  { name: 'Caminhada a cerca de 5 km/h', type: 'cardio', met: 3.8, compendiumCode: '17190' },
  { name: 'Corrida a cerca de 8 km/h', type: 'cardio', met: 8.5, compendiumCode: '12030' },
  { name: 'Corrida a cerca de 10 km/h', type: 'cardio', met: 9.3, compendiumCode: '12050' },
  { name: 'Bicicleta ergométrica', type: 'cardio', met: 6.8, compendiumCode: '01200' },
  { name: 'Elíptico, moderado', type: 'cardio', met: 5.0, compendiumCode: '02048' },
  { name: 'Remo ergômetro, moderado', type: 'cardio', met: 5.0, compendiumCode: '02071' },
  { name: 'Pular corda', type: 'cardio', met: 11.0, compendiumCode: '02068' },
  { name: 'Natação, nado livre leve', type: 'cardio', met: 5.8, compendiumCode: '18240' },
  { name: 'HIIT, moderado', type: 'cardio', met: 7.0, compendiumCode: '02210' },
  { name: 'Ioga (Hatha)', type: 'other', met: 2.3, compendiumCode: '02150' },
  { name: 'Pilates', type: 'other', met: 2.8, compendiumCode: '02105' },
  { name: 'Alongamento leve', type: 'other', met: 2.3, compendiumCode: '02101' },
];

export const exerciseInputSchema = z.object({
  name: z
    .string({ error: 'Informe o nome.' })
    .trim()
    .min(1, { error: 'Informe o nome.' })
    .max(EXERCISE_NAME_MAX, { error: `Use até ${EXERCISE_NAME_MAX} caracteres.` }),
  type: z.enum(EXERCISE_TYPES, { error: 'Escolha o tipo.' }),
  met: z
    .number({ error: 'Informe o MET.' })
    .min(MIN_MET, { error: 'Use um MET entre 1 e 20.' })
    .max(MAX_MET, { error: 'Use um MET entre 1 e 20.' }),
});
export type ExerciseInput = z.infer<typeof exerciseInputSchema>;
export const exercisePatchSchema = exerciseInputSchema.partial();
export type ExercisePatch = z.infer<typeof exercisePatchSchema>;

const notNegative = (max: number, label: string) =>
  z
    .number({ error: 'Informe um número.' })
    .min(0, { error: 'Use um valor que não seja negativo.' })
    .max(max, { error: `Use no máximo ${max.toLocaleString('pt-BR')} ${label}.` });

/** Série: repetições e carga (musculação) ou duração e distância (cardio); tudo opcional. */
export const workoutSetSchema = z.object({
  reps: notNegative(1000, 'repetições').int({ error: 'Use um número inteiro.' }).nullish(),
  loadKg: notNegative(1000, 'kg').nullish(),
  durationMin: notNegative(MAX_WORKOUT_MIN, 'min').nullish(),
  distanceKm: notNegative(500, 'km').nullish(),
});
export type WorkoutSetInput = z.infer<typeof workoutSetSchema>;

export const workoutInputSchema = z.object({
  date: diaryDateSchema,
  durationMin: z
    .number({ error: 'Informe a duração.' })
    .int({ error: 'Use minutos inteiros.' })
    .min(1, { error: 'Use de 1 a 600 minutos.' })
    .max(MAX_WORKOUT_MIN, { error: 'Use de 1 a 600 minutos.' }),
  exercises: z
    .array(
      z.object({
        exerciseId: z.uuid({ error: 'Escolha um exercício.' }),
        sets: z.array(workoutSetSchema).max(MAX_SETS, { error: `Use até ${MAX_SETS} séries.` }),
      }),
      { error: 'Adicione pelo menos um exercício.' },
    )
    .min(1, { error: 'Adicione pelo menos um exercício.' })
    .max(MAX_WORKOUT_EXERCISES, { error: `Use até ${MAX_WORKOUT_EXERCISES} exercícios.` }),
});
export type WorkoutInput = z.infer<typeof workoutInputSchema>;

/** Período de treinos (GET /workouts): datas válidas e início antes do fim. */
export const workoutRangeSchema = z
  .object({ from: diaryDateSchema, to: diaryDateSchema })
  .refine((range) => range.from <= range.to, {
    error: 'A data inicial vem antes da final.',
    path: ['from'],
  });
