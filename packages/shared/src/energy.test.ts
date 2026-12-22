import { describe, expect, it } from 'vitest';
import {
  ageOn,
  calculateBmr,
  calculateTargets,
  calculateTdee,
  calculateWorkoutKcal,
  daysBetween,
  isCheckInDue,
  todayInSaoPaulo,
} from './energy.ts';

const H06 = {
  sex: 'male',
  ageYears: 30,
  heightCm: 180,
  weightKg: 80,
  activityLevel: 'moderate',
  goal: 'maintain',
} as const;

describe('calculateBmr (Mifflin-St Jeor)', () => {
  it('calcula a TMB do exemplo da H06 (homem, 30 anos, 180 cm, 80 kg)', () => {
    expect(calculateBmr(H06)).toBe(1780);
  });

  it('aplica a constante feminina (−161)', () => {
    // 10·60 + 6,25·165 − 5·25 − 161 = 1345,25
    expect(calculateBmr({ sex: 'female', ageYears: 25, heightCm: 165, weightKg: 60 })).toBe(1345);
  });

  it('recusa valores não positivos', () => {
    expect(() => calculateBmr({ sex: 'male', ageYears: 30, heightCm: 0, weightKg: 80 })).toThrow(
      RangeError,
    );
  });
});

describe('calculateTargets (ADR-011)', () => {
  it('reproduz o exemplo da H06: 1.780 / 2.759 / 128 / 77 / 389 / 2.800', () => {
    expect(calculateTargets(H06)).toEqual({
      bmr: 1780,
      tdee: 2759,
      kcal: 2759,
      proteinG: 128,
      fatG: 77,
      carbsG: 389,
      waterMl: 2800,
    });
  });

  it.each([
    ['lose', 2207, 160],
    ['gain', 3035, 144],
    ['recomp', 2483, 160],
  ] as const)('objetivo %s ajusta calorias e proteína', (goal, kcal, proteinG) => {
    const targets = calculateTargets({ ...H06, goal });
    expect(targets.kcal).toBe(kcal);
    expect(targets.proteinG).toBe(proteinG);
  });

  it('a meta nunca fica abaixo da TMB', () => {
    // Sedentário perdendo peso: 1780 × 1,2 × 0,8 = 1709 < TMB
    const targets = calculateTargets({ ...H06, activityLevel: 'sedentary', goal: 'lose' });
    expect(targets.kcal).toBe(targets.bmr);
  });

  it('carboidrato nunca fica negativo', () => {
    const targets = calculateTargets({
      sex: 'female',
      ageYears: 80,
      heightCm: 100,
      weightKg: 300,
      activityLevel: 'sedentary',
      goal: 'lose',
    });
    expect(targets.carbsG).toBe(0);
  });

  it('gasto diário usa o fator de atividade', () => {
    expect(calculateTdee(1780, 'sedentary')).toBe(2136);
    expect(calculateTdee(1780, 'very_active')).toBe(3382);
  });
});

describe('calculateWorkoutKcal (MET)', () => {
  it('peso × horas × média dos MET', () => {
    // 80 kg × 0,5 h × (6 + 4) / 2 = 200
    expect(calculateWorkoutKcal({ weightKg: 80, durationMin: 30, mets: [6, 4] })).toBe(200);
  });

  it('sem exercícios ou sem duração, zero', () => {
    expect(calculateWorkoutKcal({ weightKg: 80, durationMin: 30, mets: [] })).toBe(0);
    expect(calculateWorkoutKcal({ weightKg: 80, durationMin: 0, mets: [5] })).toBe(0);
  });
});

describe('datas', () => {
  it('hoje no fuso de São Paulo (UTC−3)', () => {
    expect(todayInSaoPaulo(new Date('2026-12-23T02:30:00Z'))).toBe('2026-12-22');
    expect(todayInSaoPaulo(new Date('2026-12-23T03:30:00Z'))).toBe('2026-12-23');
  });

  it('idade em anos completos', () => {
    expect(ageOn('2008-12-22', '2026-12-22')).toBe(18);
    expect(ageOn('2008-12-23', '2026-12-22')).toBe(17);
    expect(ageOn('2008-11-30', '2026-12-22')).toBe(18);
    expect(ageOn('2008-01-15', '2026-12-22')).toBe(18);
  });

  it('check-in vence com 30 dias ou mais', () => {
    expect(daysBetween('2026-11-22', '2026-12-22')).toBe(30);
    expect(isCheckInDue('2026-11-22', '2026-12-22')).toBe(true);
    expect(isCheckInDue('2026-11-23', '2026-12-22')).toBe(false);
  });
});
