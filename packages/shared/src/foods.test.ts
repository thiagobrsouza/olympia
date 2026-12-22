import { describe, expect, it } from 'vitest';
import {
  foodInputSchema,
  foodPatchSchema,
  hasMacroMismatch,
  kcalFromMacros,
  normalizeSearch,
} from './foods.ts';

const valid = {
  name: ' Iogurte natural ',
  unit: 'g',
  servingSize: 170,
  kcal100: 62,
  protein100: 4.1,
  carbs100: 6,
  fat100: 3,
} as const;

describe('normalizeSearch', () => {
  it('tira acento, maiúscula e espaços extras', () => {
    expect(normalizeSearch('  Pão  FRANCÊS, Maçã ')).toBe('pao frances, maca');
  });
});

describe('foodInputSchema (H08)', () => {
  it('aceita um alimento válido e apara o nome', () => {
    const parsed = foodInputSchema.parse(valid);
    expect(parsed.name).toBe('Iogurte natural');
  });

  it.each([
    [{ name: '  ' }, 'Informe o nome.'],
    [{ kcal100: -1 }, 'Use um valor que não seja negativo.'],
    [{ protein100: undefined }, 'Informe um número.'],
    [{ servingSize: 0 }, 'Use um valor maior que zero.'],
    [{ unit: 'kg' }, 'Escolha g ou ml.'],
    [{ kcal100: 1001 }, 'Use no máximo 1.000.'],
  ])('recusa %o', (change, message) => {
    const result = foodInputSchema.safeParse({ ...valid, ...change });
    expect(result.error?.issues[0]?.message).toBe(message);
  });

  it('fibra é opcional e o parcial aceita só um campo', () => {
    expect(foodInputSchema.safeParse({ ...valid, fiber100: null }).success).toBe(true);
    expect(foodPatchSchema.safeParse({ kcal100: 70 }).success).toBe(true);
  });
});

describe('macros incoerentes (H08)', () => {
  it('4·P + 4·C + 9·G', () => {
    expect(kcalFromMacros({ protein100: 10, carbs100: 20, fat100: 5 })).toBe(165);
  });

  it('avisa só acima de kcal + 20%', () => {
    expect(hasMacroMismatch({ kcal100: 100, protein100: 10, carbs100: 20, fat100: 0 })).toBe(false);
    expect(hasMacroMismatch({ kcal100: 100, protein100: 10, carbs100: 20, fat100: 0.9 })).toBe(
      true,
    );
  });
});
