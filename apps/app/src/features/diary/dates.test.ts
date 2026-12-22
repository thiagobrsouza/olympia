import { dateLabel, diaryDateParam } from './dates';

describe('datas do diário', () => {
  it('nomeia hoje e ontem; o resto vira dd/mm/aaaa', () => {
    expect(dateLabel('2026-12-22', '2026-12-22')).toBe('Hoje');
    expect(dateLabel('2026-12-21', '2026-12-22')).toBe('Ontem');
    expect(dateLabel('2026-12-01', '2026-12-22')).toBe('01/12/2026');
  });

  it('aceita da URL só datas até hoje', () => {
    expect(diaryDateParam('2026-12-20', '2026-12-22')).toBe('2026-12-20');
    expect(diaryDateParam('2026-12-23', '2026-12-22')).toBe('2026-12-22');
    expect(diaryDateParam('ontem', '2026-12-22')).toBe('2026-12-22');
    expect(diaryDateParam(undefined, '2026-12-22')).toBe('2026-12-22');
  });
});
