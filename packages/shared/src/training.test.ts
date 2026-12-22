import { describe, expect, it } from 'vitest';
import { shiftDate } from './diary.ts';
import { calculateWorkoutKcal, todayInSaoPaulo } from './energy.ts';
import {
  DEFAULT_MET,
  EXERCISE_SUGGESTIONS,
  exerciseInputSchema,
  workoutInputSchema,
  workoutRangeSchema,
} from './training.ts';

const today = todayInSaoPaulo();
const exerciseId = '11111111-1111-4111-8111-111111111111';
const firstError = (result: { error?: { issues: { message: string }[] } }) =>
  result.error?.issues[0]?.message;

describe('exercícios (H13)', () => {
  it('MET padrão por tipo e sugestões dentro de 1–20, com código do Compendium', () => {
    expect(DEFAULT_MET).toEqual({ strength: 3.5, cardio: 7.3, other: 3.8 });
    expect(EXERCISE_SUGGESTIONS.length).toBeGreaterThanOrEqual(10);
    for (const suggestion of EXERCISE_SUGGESTIONS) {
      expect(exerciseInputSchema.safeParse(suggestion).success).toBe(true);
      expect(suggestion.compendiumCode).toMatch(/^\d{5}$/);
    }
    expect(new Set(EXERCISE_SUGGESTIONS.map((s) => s.name)).size).toBe(EXERCISE_SUGGESTIONS.length);
  });

  it.each([
    [{ name: ' ' }, 'Informe o nome.'],
    [{ met: 0.5 }, 'Use um MET entre 1 e 20.'],
    [{ met: 21 }, 'Use um MET entre 1 e 20.'],
    [{ type: 'yoga' }, 'Escolha o tipo.'],
  ])('recusa %o', (change, message) => {
    expect(
      firstError(
        exerciseInputSchema.safeParse({ name: 'Supino', type: 'strength', met: 3.5, ...change }),
      ),
    ).toBe(message);
  });
});

describe('treinos (H14)', () => {
  const valid = {
    date: today,
    durationMin: 60,
    exercises: [
      {
        exerciseId,
        sets: [
          { reps: 10, loadKg: 40 },
          { reps: 8, loadKg: 42.5 },
        ],
      },
    ],
  };

  it('aceita um treino válido', () => {
    expect(workoutInputSchema.safeParse(valid).success).toBe(true);
    expect(
      workoutInputSchema.safeParse({
        ...valid,
        exercises: [{ exerciseId, sets: [{ durationMin: 30, distanceKm: 5 }] }],
      }).success,
    ).toBe(true);
  });

  it.each([
    [{ durationMin: 0 }, 'Use de 1 a 600 minutos.'],
    [{ durationMin: 601 }, 'Use de 1 a 600 minutos.'],
    [{ exercises: [] }, 'Adicione pelo menos um exercício.'],
    [{ exercises: [{ exerciseId, sets: [{ reps: -1 }] }] }, 'Use um valor que não seja negativo.'],
    [
      { exercises: [{ exerciseId, sets: [{ loadKg: -5 }] }] },
      'Use um valor que não seja negativo.',
    ],
    [{ date: shiftDate(today, 1) }, 'Escolha hoje ou um dia anterior.'],
  ])('recusa %o', (change, message) => {
    expect(firstError(workoutInputSchema.safeParse({ ...valid, ...change }))).toBe(message);
  });

  it('gasto = peso × horas × média dos MET', () => {
    expect(calculateWorkoutKcal({ weightKg: 80, durationMin: 60, mets: [3.5, 7.3] })).toBe(432);
    expect(calculateWorkoutKcal({ weightKg: 80, durationMin: 60, mets: [] })).toBe(0);
  });

  it('período: início antes do fim', () => {
    expect(workoutRangeSchema.safeParse({ from: '2026-12-01', to: '2026-12-10' }).success).toBe(
      true,
    );
    expect(firstError(workoutRangeSchema.safeParse({ from: '2026-12-10', to: '2026-12-01' }))).toBe(
      'A data inicial vem antes da final.',
    );
  });
});
