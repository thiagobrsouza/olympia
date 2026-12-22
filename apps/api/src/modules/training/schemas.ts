// Respostas de exercícios e treinos, usadas também pelo painel do dia.
import { EXERCISE_TYPES } from '@olympia/shared';
import { z } from 'zod';

export const exerciseResponse = z.object({
  id: z.uuid(),
  name: z.string(),
  type: z.enum(EXERCISE_TYPES),
  met: z.number(),
});
export const setResponse = z.object({
  setNumber: z.number(),
  reps: z.number().nullable(),
  loadKg: z.number().nullable(),
  durationMin: z.number().nullable(),
  distanceKm: z.number().nullable(),
});
export const workoutResponse = z.object({
  id: z.uuid(),
  date: z.string(),
  durationMin: z.number(),
  kcalBurned: z.number(),
  exercises: z.array(
    z.object({
      exerciseId: z.uuid().nullable(),
      name: z.string(),
      type: z.enum(EXERCISE_TYPES),
      met: z.number(),
      sets: z.array(setResponse),
    }),
  ),
});
