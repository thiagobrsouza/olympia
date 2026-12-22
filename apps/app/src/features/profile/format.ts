// Conversões entre o que a pessoa digita (formato brasileiro) e o que a API espera.

/** "10/05/1996" → "1996-05-10"; null se não estiver no formato DD/MM/AAAA. */
export function parseBrDate(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const [, day, month, year] = match;
  return `${year}-${month}-${day}`;
}

/** "1996-05-10" → "10/05/1996". */
export function formatBrDate(iso: string): string {
  const [year, month, day] = iso.split('-');
  return `${day}/${month}/${year}`;
}

/** Máscara enquanto digita: só números, com as barras no lugar. */
export function maskBrDate(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/');
}

/** "80,5" ou "80.5" → 80.5; undefined se vazio; NaN se não for número. */
export function parseDecimal(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return /^\d+([.,]\d+)?$/.test(trimmed) ? Number(trimmed.replace(',', '.')) : Number.NaN;
}

/** Número no formato brasileiro (2.759; 80,5). */
export const formatNumber = (value: number) => value.toLocaleString('pt-BR');

/** Número para preencher um campo (80.5 → "80,5"). */
export const toFieldText = (value: number | undefined) =>
  value === undefined ? '' : String(value).replace('.', ',');
