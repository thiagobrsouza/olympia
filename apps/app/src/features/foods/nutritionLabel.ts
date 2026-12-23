import type { FoodUnit } from '@olympia/shared';

/** O que deu para ler da tabela: só os campos encontrados, já na base de 100 g/ml do formulário. */
export interface LabelReading {
  unit?: FoodUnit;
  servingSize?: number;
  kcal100?: number;
  protein100?: number;
  carbs100?: number;
  fat100?: number;
  fiber100?: number;
}

type Nutrient = 'kcal100' | 'protein100' | 'carbs100' | 'fat100' | 'fiber100';

const NUMBER = /(\d+(?:[.,]\d+)?)/;

/** Rótulos da tabela brasileira (RDC 429/2020 e o modelo anterior), já sem acento. */
const NUTRIENTS: { field: Nutrient; keyword: RegExp; skip?: RegExp }[] = [
  { field: 'kcal100', keyword: /valor energetico|energia/ },
  { field: 'carbs100', keyword: /carboidratos?/ },
  { field: 'protein100', keyword: /proteinas?/ },
  { field: 'fat100', keyword: /gorduras? totais|gordura total|lipidios/ },
  { field: 'fat100', keyword: /gorduras?/, skip: /saturad|trans|mono|poli/ },
  { field: 'fiber100', keyword: /fibras?/ },
];

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const toNumber = (text: string) => Number(text.replace(',', '.'));
const round1 = (value: number) => Math.round(value * 10) / 10;

/** Primeiro número depois do rótulo. Na energia, prefere o que vem colado a "kcal" (não o kJ). */
function valueAfter(line: string, keyword: RegExp, field: Nutrient): number | null {
  const match = keyword.exec(line);
  if (!match) return null;
  const rest = line.slice(match.index + match[0].length);
  if (field === 'kcal100') {
    const kcal = /(\d+(?:[.,]\d+)?)\s*kcal/.exec(rest);
    if (kcal) return toNumber(kcal[1]!);
  }
  const number = NUMBER.exec(rest);
  return number ? toNumber(number[1]!) : null;
}

/**
 * Lê o texto reconhecido de uma tabela nutricional (H21). Usa a coluna de 100 g/ml quando a
 * tabela tem; senão, converte os valores da porção. Devolve null se não achar nada útil.
 */
export function parseNutritionLabel(blocks: string[]): LabelReading | null {
  const lines = blocks
    .flatMap((block) => block.split('\n'))
    .map(normalize)
    .map((line) => line.trim())
    .filter(Boolean);

  let unit: FoodUnit | undefined;
  let servingSize: number | undefined;
  for (const line of lines) {
    const serving = /porcao\s*(?:de|:)?\s*(\d+(?:[.,]\d+)?)\s*(g|ml)\b/.exec(line);
    if (serving) {
      servingSize = toNumber(serving[1]!);
      unit = serving[2] as FoodUnit;
      break;
    }
  }
  // Tabela no padrão atual: cabeçalho com a coluna "100 g" (fora da linha da porção).
  const has100Column = lines.some((line) => !/porcao/.test(line) && /\b100\s*(g|ml)\b/.test(line));
  if (!has100Column && !servingSize) return null;
  const factor = has100Column ? 1 : 100 / servingSize!;

  const values: Partial<Record<Nutrient, number>> = {};
  for (const { field, keyword, skip } of NUTRIENTS) {
    if (values[field] !== undefined) continue;
    for (const line of lines) {
      if (skip?.test(line)) continue;
      const value = valueAfter(line, keyword, field);
      if (value !== null) {
        values[field] = round1(value * factor);
        break;
      }
    }
  }
  if (Object.keys(values).length === 0) return null;

  return {
    ...(unit !== undefined && { unit }),
    ...(servingSize !== undefined && { servingSize }),
    ...values,
  };
}
