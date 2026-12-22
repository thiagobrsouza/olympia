import { describe, expect, it } from 'vitest';
import { calculateBmr } from './energy.ts';

describe('calculateBmr (Mifflin-St Jeor)', () => {
  it('calcula a TMB do exemplo da H06 (homem, 30 anos, 180 cm, 80 kg)', () => {
    expect(calculateBmr({ sex: 'male', ageYears: 30, heightCm: 180, weightKg: 80 })).toBe(1780);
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
