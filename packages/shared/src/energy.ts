// Cálculos de gasto energético (ADR-011). Funções puras, sem I/O.

export type BiologicalSex = 'male' | 'female';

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
