import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  checkInDeltas,
  checkInInputSchema,
  checkInPatchSchema,
  isoDateSchema,
  measurementsSchema,
  profileInputSchema,
  targetsInputSchema,
} from './profile.ts';

const valid = {
  sex: 'male',
  birthDate: '1996-05-10',
  heightCm: 180,
  activityLevel: 'moderate',
  weightKg: 80,
} as const;

const firstMessage = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.error?.issues[0]?.message;

describe('profileInputSchema (H05)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-22T15:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('aceita dados válidos', () => {
    expect(profileInputSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ['altura 99', { heightCm: 99 }, 'Use um valor entre 100 e 250 cm.'],
    ['altura 251', { heightCm: 251 }, 'Use um valor entre 100 e 250 cm.'],
    ['peso 29', { weightKg: 29 }, 'Use um valor entre 30 e 300 kg.'],
    ['peso 301', { weightKg: 301 }, 'Use um valor entre 30 e 300 kg.'],
    ['17 anos', { birthDate: '2008-12-23' }, 'O Olympia é para quem tem de 18 a 120 anos.'],
    ['121 anos', { birthDate: '1905-12-21' }, 'O Olympia é para quem tem de 18 a 120 anos.'],
    ['sem atividade', { activityLevel: 'x' }, 'Escolha um nível de atividade.'],
  ])('recusa %s', (_case, change, message) => {
    expect(firstMessage(profileInputSchema.safeParse({ ...valid, ...change }))).toBe(message);
  });

  it('aceita exatamente 18 anos hoje', () => {
    expect(profileInputSchema.safeParse({ ...valid, birthDate: '2008-12-22' }).success).toBe(true);
  });
});

describe('isoDateSchema', () => {
  it.each(['2026-02-30', '2026-13-01', '22/12/2026', ''])('recusa %s', (value) => {
    expect(isoDateSchema.safeParse(value).success).toBe(false);
  });
});

describe('measurementsSchema (H15)', () => {
  it('aceita vazio e valores na faixa', () => {
    expect(measurementsSchema.safeParse({}).success).toBe(true);
    expect(measurementsSchema.safeParse({ waistCm: 82.5, bodyFatPct: 18 }).success).toBe(true);
  });

  it.each([
    [{ waistCm: 9 }, 'Use um valor entre 10 e 300 cm.'],
    [{ calfCm: 301 }, 'Use um valor entre 10 e 300 cm.'],
    [{ bodyFatPct: 1 }, 'Use um valor entre 2 e 70 %.'],
    [{ bodyFatPct: 71 }, 'Use um valor entre 2 e 70 %.'],
  ])('recusa %o', (value, message) => {
    expect(firstMessage(measurementsSchema.safeParse(value))).toBe(message);
  });

  it('recusa campo desconhecido', () => {
    expect(measurementsSchema.safeParse({ neckCm: 40 }).success).toBe(false);
  });
});

describe('targetsInputSchema (H06)', () => {
  const targets = { kcal: 2000, proteinG: 120, carbsG: 250, fatG: 60, waterMl: 2500 };

  it('aceita metas inteiras', () => {
    expect(targetsInputSchema.safeParse(targets).success).toBe(true);
  });

  it('recusa decimais, zero calorias e números absurdos', () => {
    expect(firstMessage(targetsInputSchema.safeParse({ ...targets, proteinG: 1.5 }))).toBe(
      'Use um número inteiro.',
    );
    expect(targetsInputSchema.safeParse({ ...targets, kcal: 0 }).success).toBe(false);
    expect(firstMessage(targetsInputSchema.safeParse({ ...targets, kcal: 10_001 }))).toBe(
      'Use no máximo 10.000.',
    );
  });
});

describe('checkInInputSchema (H16)', () => {
  it('aceita só o peso', () => {
    expect(checkInInputSchema.safeParse({ weightKg: 78.4 }).success).toBe(true);
  });

  it('exige o peso', () => {
    expect(firstMessage(checkInInputSchema.safeParse({}))).toBe('Informe um número.');
  });
});

describe('check-in: data, edição e variações (H15, H16)', () => {
  const tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);

  it('recusa data futura e aceita edição parcial', () => {
    expect(firstMessage(checkInInputSchema.safeParse({ weightKg: 80, date: tomorrow }))).toBe(
      'Escolha hoje ou um dia anterior.',
    );
    expect(checkInPatchSchema.safeParse({}).success).toBe(true);
    expect(firstMessage(checkInPatchSchema.safeParse({ measurements: { bodyFatPct: 80 } }))).toBe(
      'Use um valor entre 2 e 70 %.',
    );
  });

  it('variações só do que existe nos dois, com 1 casa', () => {
    const first = { weightKg: 82.4, measurements: { waistCm: 90, hipCm: 100 } };
    const now = { weightKg: 80, measurements: { waistCm: 87.55, chestCm: 100 } };
    expect(checkInDeltas(now, first)).toEqual({ weightKg: -2.4, waistCm: -2.5 });
    expect(checkInDeltas({ weightKg: 80, measurements: null }, first)).toEqual({ weightKg: -2.4 });
    expect(checkInDeltas(now, null)).toEqual({});
  });
});
