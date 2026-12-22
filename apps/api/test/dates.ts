import { todayInSaoPaulo } from '@olympia/shared';

/** Nascimento em 1º de janeiro, `age` anos antes do ano corrente (fuso de São Paulo). */
export const bornYearsAgo = (age: number) => {
  const [year] = todayInSaoPaulo().split('-');
  return `${Number(year) - age}-01-01`;
};
