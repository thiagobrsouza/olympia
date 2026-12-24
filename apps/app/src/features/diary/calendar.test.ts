import { monthGrid, monthOf, shiftMonth } from './calendar';

describe('calendário do mês', () => {
  it('dezembro de 2026 começa numa terça e tem 31 dias em 5 semanas', () => {
    const weeks = monthGrid('2026-12');
    expect(weeks).toHaveLength(5);
    expect(weeks[0]!.slice(0, 2)).toEqual([null, null]);
    expect(weeks[0]![2]).toEqual({ date: '2026-12-01', day: 1 });
    const days = weeks.flat().filter(Boolean);
    expect(days).toHaveLength(31);
    expect(days.at(-1)).toEqual({ date: '2026-12-31', day: 31 });
    expect(weeks.every((week) => week.length === 7)).toBe(true);
  });

  it('fevereiro bissexto tem 29 dias', () => {
    expect(monthGrid('2028-02').flat().filter(Boolean)).toHaveLength(29);
    expect(monthGrid('2027-02').flat().filter(Boolean)).toHaveLength(28);
  });

  it('troca de mês atravessando o ano', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(shiftMonth('2026-03', -14)).toBe('2025-01');
    expect(monthOf('2026-12-24')).toBe('2026-12');
  });
});
