// Conversão da planilha oficial da TACO 4ª ed. (NEPA/UNICAMP) para o catálogo do app (ADR-010).
// Entram só os itens das categorias pedidas na spec 02, escolhidos por regras objetivas
// (grupo da TACO + palavras do nome), nunca digitados à mão.
import type { FoodCategory } from '@olympia/shared';
import { readWorkbook, type CellValue } from './xlsx.ts';

export const TACO_SHEET = 'CMVCol taco3';

/** Colunas da aba principal: valores por 100 g da parte comestível. */
const COLUMNS = {
  code: 'A',
  name: 'B',
  kcal: 'D',
  protein: 'F',
  fat: 'G',
  carbs: 'I',
  fiber: 'J',
} as const;

export interface TacoItem {
  code: number;
  name: string;
  group: string;
  kcal: number | null;
  protein: number | null;
  fat: number | null;
  carbs: number | null;
  fiber: number | null;
}

/**
 * Valor numérico de uma célula. "Tr" (traço) vira 0; "NA" (não analisado), "*" e
 * células vazias viram null.
 */
export function cellNumber(value: CellValue | undefined): number | null {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim() === 'Tr') return 0;
  return null;
}

/** Todos os itens da TACO, com o grupo (cabeçalho de seção) a que pertencem. */
export function parseTaco(file: Buffer): TacoItem[] {
  const sheet = readWorkbook(file).get(TACO_SHEET);
  if (!sheet) throw new Error(`A planilha não tem a aba "${TACO_SHEET}".`);
  const items: TacoItem[] = [];
  let group = '';
  for (const [, row] of [...sheet].sort(([a], [b]) => a - b)) {
    const code = row.get(COLUMNS.code);
    const name = row.get(COLUMNS.name);
    // Linha de seção: só a coluna A, com o nome do grupo (cabeçalhos repetidos começam com "Número").
    if (typeof code === 'string' && name === undefined) {
      if (!code.startsWith('Número')) group = code.trim();
      continue;
    }
    if (typeof code !== 'number' || typeof name !== 'string') continue;
    items.push({
      code,
      name: name.replace(/\s+/g, ' ').trim(),
      group,
      kcal: cellNumber(row.get(COLUMNS.kcal)),
      protein: cellNumber(row.get(COLUMNS.protein)),
      fat: cellNumber(row.get(COLUMNS.fat)),
      carbs: cellNumber(row.get(COLUMNS.carbs)),
      fiber: cellNumber(row.get(COLUMNS.fiber)),
    });
  }
  return items;
}

/** Partes do nome da TACO ("Frango, peito, sem pele, grelhado" → ["frango", "peito", ...]). */
const parts = (name: string) =>
  name
    .toLowerCase()
    .split(',')
    .map((part) => part.trim());
const isRaw = (name: string) => parts(name).some((part) => part === 'cru' || part === 'crua');
const PREPARED = /^(cozid[oa]|grelhad[oa]|assad[oa]|frit[oa]|à milanesa)$/;
const isPrepared = (name: string) => parts(name).some((part) => PREPARED.test(part));
const startsWith = (name: string, ...prefixes: string[]) =>
  prefixes.some((prefix) => name.toLowerCase().startsWith(prefix.toLowerCase()));

/** Regras de cada categoria pedida (spec 02). A ordem decide em caso de empate. */
const RULES: { category: FoodCategory; matches: (item: TacoItem) => boolean }[] = [
  {
    // "frutas gerais": frutas in natura.
    category: 'fruits',
    matches: ({ group, name }) => group === 'Frutas e derivados' && isRaw(name),
  },
  {
    // "tubérculos gerais: batata, mandioca, milho, grão de bico etc".
    category: 'tubers_grains',
    matches: ({ name }) =>
      (startsWith(name, 'Batata, baroa', 'Batata, doce', 'Batata, inglesa', 'Cará,', 'Inhame,') &&
        (isRaw(name) || /cozid[oa]$/.test(name))) ||
      startsWith(name, 'Mandioca, cozida', 'Mandioca, crua') ||
      startsWith(name, 'Milho, verde') ||
      startsWith(name, 'Grão-de-bico', 'Lentilha,', 'Ervilha,'),
  },
  {
    // "carboidratos principais preparados para consumo: arroz, feijão, pão francês, aveia".
    category: 'prepared_carbs',
    matches: ({ name }) =>
      (startsWith(name, 'Arroz,') && /cozido$/.test(name)) ||
      (startsWith(name, 'Feijão,') && /cozido$/.test(name)) ||
      name === 'Pão, trigo, francês' ||
      startsWith(name, 'Aveia, flocos'),
  },
  {
    // "carnes vermelhas preparadas, frango cortes preparados, carnes suínas preparadas, ovos".
    category: 'proteins_eggs',
    matches: ({ name }) =>
      (startsWith(name, 'Carne, bovina,', 'Frango,', 'Porco,') && isPrepared(name)) ||
      (startsWith(name, 'Ovo, de galinha') && !isRaw(name)),
  },
  {
    // "leite": leite de vaca ou de cabra (sem achocolatado).
    category: 'dairy',
    matches: ({ group, name }) =>
      group === 'Leite e derivados' &&
      startsWith(name, 'Leite, de vaca', 'Leite, de cabra') &&
      !name.toLowerCase().includes('achocolatado'),
  },
];

export interface CatalogFood {
  code: number;
  name: string;
  category: FoodCategory;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number | null;
}

/**
 * Arredonda para 2 casas (a TACO publica médias com muitas casas). O carboidrato da TACO
 * é calculado por diferença e às vezes sai levemente negativo (ex.: −0,01 g): vira 0.
 */
const round2 = (value: number) => Math.max(0, Math.round(value * 100) / 100);

/** Itens das categorias que ficaram de fora por não ter valores publicados na TACO. */
export function itemsWithoutValues(items: TacoItem[]): TacoItem[] {
  return items.filter((item) => RULES.some(({ matches }) => matches(item)) && !hasCoreValues(item));
}

const hasCoreValues = ({ kcal, protein, carbs, fat }: TacoItem) =>
  kcal !== null && protein !== null && carbs !== null && fat !== null;

/**
 * Itens das categorias pedidas, em ordem de código, com valores por 100 g. Itens sem
 * energia ou macros publicados (ex.: "*", análises em reavaliação) ficam de fora:
 * nenhum valor é inventado.
 */
export function selectCatalog(items: TacoItem[]): CatalogFood[] {
  const catalog: CatalogFood[] = [];
  for (const item of items) {
    const rule = RULES.find(({ matches }) => matches(item));
    if (!rule || !hasCoreValues(item)) continue;
    catalog.push({
      code: item.code,
      name: item.name,
      category: rule.category,
      kcal: round2(item.kcal!),
      protein: round2(item.protein!),
      carbs: round2(item.carbs!),
      fat: round2(item.fat!),
      fiber: item.fiber === null ? null : round2(item.fiber),
    });
  }
  return catalog.sort((a, b) => a.code - b.code);
}

const sqlText = (value: string) => `'${value.replaceAll("'", "''")}'`;
const sqlNumber = (value: number | null) => (value === null ? 'NULL' : String(value));

/** Migração de dados com o catálogo (idempotente: não duplica se o código já existir). */
export function catalogMigrationSql(
  catalog: CatalogFood[],
  normalize: (text: string) => string,
): string {
  const rows = catalog.map(
    (food) =>
      `  (${sqlText(food.name)}, ${sqlText(normalize(food.name))}, ${sqlText(food.category)}, 'taco', ${sqlText(String(food.code))}, 'g', 100, ${sqlNumber(food.kcal)}, ${sqlNumber(food.protein)}, ${sqlNumber(food.carbs)}, ${sqlNumber(food.fat)}, ${sqlNumber(food.fiber)})`,
  );
  return [
    '-- Catálogo oficial: TACO 4ª ed. (NEPA/UNICAMP), valores por 100 g (ADR-010).',
    '-- Gerado por `npm run taco:generate -w @olympia/api` a partir de data/taco/. Não edite à mão.',
    'INSERT INTO "foods" ("name", "search_name", "category", "source", "source_code", "unit", "serving_size", "kcal_100", "protein_100", "carbs_100", "fat_100", "fiber_100") VALUES',
    `${rows.join(',\n')}`,
    'ON CONFLICT ("source_code") WHERE "source" = \'taco\' DO NOTHING;',
    '',
  ].join('\n');
}
