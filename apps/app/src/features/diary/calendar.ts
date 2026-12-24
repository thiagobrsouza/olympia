// Grade do calendário do mês (H12): semanas de domingo a sábado, como no calendário brasileiro.

/** Um dia da grade; null nas casas vazias antes do dia 1 e depois do último dia. */
export type CalendarCell = { date: string; day: number } | null;

const pad = (value: number) => String(value).padStart(2, '0');

/** "2026-12" → ano e mês (1 a 12). */
export function parseMonth(month: string): { year: number; month: number } {
  const [year, value] = month.split('-').map(Number);
  return { year: year!, month: value! };
}

/** Mês ("aaaa-mm") de uma data "aaaa-mm-dd". */
export const monthOf = (date: string) => date.slice(0, 7);

/** Soma meses a "aaaa-mm" (pode ser negativo). */
export function shiftMonth(month: string, delta: number): string {
  const { year, month: value } = parseMonth(month);
  const index = year * 12 + (value - 1) + delta;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}

/** Semanas do mês, cada uma com 7 casas (domingo primeiro). */
export function monthGrid(month: string): CalendarCell[][] {
  const { year, month: value } = parseMonth(month);
  // Date.UTC evita depender do fuso do aparelho só para saber o dia da semana.
  const firstWeekday = new Date(Date.UTC(year, value - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, value, 0)).getUTCDate();
  const cells: CalendarCell[] = Array.from({ length: firstWeekday }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ date: `${month}-${pad(day)}`, day });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: CalendarCell[][] = [];
  for (let start = 0; start < cells.length; start += 7) weeks.push(cells.slice(start, start + 7));
  return weeks;
}
