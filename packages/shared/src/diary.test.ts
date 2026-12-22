import { describe, expect, it } from 'vitest';
import {
  balanceKcal,
  diaryDateSchema,
  foodLogInputSchema,
  logMealTemplateSchema,
  mealTemplateInputSchema,
  nutrientsFor,
  shiftDate,
  sumNutrients,
  waterLogInputSchema,
} from './diary.ts';
import { todayInSaoPaulo } from './energy.ts';

const foodId = '11111111-1111-4111-8111-111111111111';
const today = todayInSaoPaulo();
const firstError = (result: { error?: { issues: { message: string }[] } }) =>
  result.error?.issues[0]?.message;

describe('datas do diário', () => {
  it('aceita hoje e dias anteriores; recusa o futuro e datas inválidas', () => {
    expect(diaryDateSchema.safeParse(today).success).toBe(true);
    expect(diaryDateSchema.safeParse('2026-01-31').success).toBe(true);
    expect(firstError(diaryDateSchema.safeParse(shiftDate(today, 1)))).toBe(
      'Escolha hoje ou um dia anterior.',
    );
    expect(diaryDateSchema.safeParse('2026-02-30').success).toBe(false);
  });

  it('anda dias no calendário, virando mês e ano', () => {
    expect(shiftDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('consumo (H09)', () => {
  const valid = { date: today, meal: 'lunch', foodId, quantity: 150 };

  it('aceita um registro válido', () => {
    expect(foodLogInputSchema.parse(valid)).toEqual(valid);
  });

  it.each([
    [{ quantity: 0 }, 'Use uma quantidade maior que zero.'],
    [{ quantity: -10 }, 'Use uma quantidade maior que zero.'],
    [{ quantity: 5001 }, 'Use no máximo 5.000.'],
    [{ meal: 'brunch' }, 'Escolha a refeição.'],
    [{ foodId: 'x' }, 'Escolha um alimento.'],
  ])('recusa %o', (change, message) => {
    expect(firstError(foodLogInputSchema.safeParse({ ...valid, ...change }))).toBe(message);
  });

  it('calcula nutrientes pela quantidade e soma o dia', () => {
    const rice = {
      kcal100: 128.26,
      protein100: 2.52,
      carbs100: 28.06,
      fat100: 0.23,
      fiber100: 1.56,
    };
    const portion = nutrientsFor(rice, 150);
    expect(portion).toEqual({
      kcal: 192.39,
      proteinG: 3.78,
      carbsG: 42.09,
      fatG: 0.35,
      fiberG: 2.34,
    });
    const noFiber = nutrientsFor({ ...rice, fiber100: null }, 50);
    expect(noFiber.fiberG).toBeNull();
    expect(sumNutrients([portion, noFiber])).toEqual({
      kcal: 256.52,
      proteinG: 5.04,
      carbsG: 56.12,
      fatG: 0.47,
      fiberG: 2.34,
    });
  });

  it('saldo = meta + treinos − consumido', () => {
    expect(balanceKcal(2000, 300, 1500.4)).toBe(800);
    expect(balanceKcal(2000, 0, 2500)).toBe(-500);
  });
});

describe('água (H11)', () => {
  it.each([
    [0, 'Use uma quantidade maior que zero.'],
    [-200, 'Use uma quantidade maior que zero.'],
    [5001, 'Use no máximo 5.000 ml.'],
    [250.5, 'Use um número inteiro.'],
  ])('recusa %s ml', (amountMl, message) => {
    expect(firstError(waterLogInputSchema.safeParse({ date: today, amountMl }))).toBe(message);
  });

  it('aceita 500 ml', () => {
    expect(waterLogInputSchema.safeParse({ date: today, amountMl: 500 }).success).toBe(true);
  });
});

describe('refeições padrão (H10)', () => {
  it('exige nome e pelo menos um alimento', () => {
    expect(
      firstError(
        mealTemplateInputSchema.safeParse({ name: ' ', items: [{ foodId, quantity: 1 }] }),
      ),
    ).toBe('Informe o nome.');
    expect(firstError(mealTemplateInputSchema.safeParse({ name: 'Café', items: [] }))).toBe(
      'Adicione pelo menos um alimento.',
    );
    expect(
      mealTemplateInputSchema.parse({ name: ' Café ', items: [{ foodId, quantity: 50 }] }).name,
    ).toBe('Café');
  });

  it('registro da refeição pede data, refeição e IDs', () => {
    expect(
      logMealTemplateSchema.safeParse({ date: today, meal: 'breakfast', ids: [foodId] }).success,
    ).toBe(true);
    expect(
      logMealTemplateSchema.safeParse({ date: today, meal: 'breakfast', ids: [] }).success,
    ).toBe(false);
  });
});
