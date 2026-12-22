import { FOOD_CATEGORIES, normalizeSearch } from '@olympia/shared';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestContext } from '../../../test/helpers.ts';
import {
  catalogMigrationSql,
  cellNumber,
  itemsWithoutValues,
  parseTaco,
  selectCatalog,
  type CatalogFood,
  type TacoItem,
} from './convert.ts';
import { buildCatalogMigration, CATALOG_MIGRATION_FILE, TACO_FILE } from './generate.ts';
import { decodeXml, readZip } from './xlsx.ts';

const file = readFileSync(TACO_FILE);
const items = parseTaco(file);
const catalog = selectCatalog(items);
const byCode = (code: number) => catalog.find((food) => food.code === code);

describe('planilha versionada (T026)', () => {
  it('é o mesmo arquivo documentado no README (SHA-256)', () => {
    const readme = readFileSync(new URL('../../../data/taco/README.md', import.meta.url), 'utf8');
    const sha = createHash('sha256').update(file).digest('hex');
    expect(readme).toContain(sha);
  });
});

describe('leitura da TACO', () => {
  it('lê os 597 itens da 4ª edição, com grupo', () => {
    expect(items).toHaveLength(597);
    expect(new Set(items.map((item) => item.code)).size).toBe(597);
    expect(items[0]).toMatchObject({
      code: 1,
      name: 'Arroz, integral, cozido',
      group: 'Cereais e derivados',
    });
  });

  it('traço vira 0; NA, "*" e vazio viram null', () => {
    expect(cellNumber('Tr')).toBe(0);
    expect(cellNumber('NA')).toBeNull();
    expect(cellNumber('*')).toBeNull();
    expect(cellNumber(undefined)).toBeNull();
    expect(cellNumber(12.5)).toBe(12.5);
  });

  it('decodifica entidades XML', () => {
    expect(decodeXml('P&amp;D &lt;b&gt; &#233; &#xE9; &quot;x&quot; &apos;y&apos; &zz;')).toBe(
      'P&D <b> é é "x" \'y\' &zz;',
    );
  });

  it('recusa arquivo que não é zip ou com compressão desconhecida', () => {
    expect(() => readZip(Buffer.from('não sou um zip, só um texto qualquer'))).toThrow(
      /zip válido/,
    );
    expect(() => parseTaco(zipWith({ 'xl/workbook.xml': '<workbook/>' }))).toThrow(
      /sharedStrings|_rels/,
    );
  });

  it('lê um zip mínimo com arquivo sem compressão', () => {
    const zip = zipWith({ 'a.txt': 'olá' }, 0);
    expect(readZip(zip).get('a.txt')?.toString('utf8')).toBe('olá');
  });
});

describe('catálogo das categorias pedidas (T027)', () => {
  it('as 5 categorias têm itens', () => {
    const counts = Object.fromEntries(
      FOOD_CATEGORIES.map((category) => [
        category,
        catalog.filter((food) => food.category === category).length,
      ]),
    );
    for (const category of FOOD_CATEGORIES) expect(counts[category]).toBeGreaterThan(0);
    expect(catalog).toHaveLength(148);
  });

  it.each([
    // Amostras conferidas célula a célula na planilha (valores por 100 g, 2 casas;
    // a batata cozida tem lipídeos "Tr", que vira 0).
    [3, 'Arroz, tipo 1, cozido', 'prepared_carbs', 128.26, 2.52, 28.06, 0.23, 1.56],
    [53, 'Pão, trigo, francês', 'prepared_carbs', 299.81, 7.95, 58.65, 3.1, 2.31],
    [567, 'Feijão, preto, cozido', 'prepared_carbs', 77.03, 4.48, 14.01, 0.54, 8.4],
    [91, 'Batata, inglesa, cozida', 'tubers_grains', 51.59, 1.16, 11.94, 0, 1.34],
    [182, 'Banana, prata, crua', 'fruits', 98.25, 1.27, 25.96, 0.07, 2.04],
    [410, 'Frango, peito, sem pele, grelhado', 'proteins_eggs', 159.19, 32.03, 0, 2.48, null],
    [
      488,
      'Ovo, de galinha, inteiro, cozido/10minutos',
      'proteins_eggs',
      145.7,
      13.29,
      0.61,
      9.48,
      null,
    ],
    [454, 'Leite, de cabra', 'dairy', 66.42, 3.07, 5.25, 3.75, null],
  ] as const)('%i %s', (code, name, category, kcal, protein, carbs, fat, fiber) => {
    expect(byCode(code)).toEqual<CatalogFood>({
      code,
      name,
      category,
      kcal,
      protein,
      carbs,
      fat,
      fiber,
    });
  });

  it('carboidrato negativo por diferença vira 0 e nenhum valor é negativo', () => {
    const negative = items.find((item) => item.code === 337)!;
    expect(negative.carbs).toBeLessThan(0);
    expect(byCode(337)!.carbs).toBe(0);
    for (const food of catalog) {
      expect(
        Math.min(food.kcal, food.protein, food.carbs, food.fat, food.fiber ?? 0),
      ).toBeGreaterThanOrEqual(0);
    }
  });

  it('carnes entram só preparadas e frutas só in natura', () => {
    const raw = /, (cru|crua)(,|$)/;
    expect(catalog.filter((f) => f.category === 'proteins_eggs' && raw.test(f.name))).toEqual([]);
    expect(catalog.filter((f) => f.category === 'fruits').every((f) => raw.test(f.name))).toBe(
      true,
    );
    expect(byCode(167)).toBeUndefined(); // Açaí com xarope: não é fruta in natura.
    expect(byCode(455)).toBeUndefined(); // Leite achocolatado.
  });

  it('itens sem valores publicados ("*") ficam de fora, sem inventar números', () => {
    expect(itemsWithoutValues(items).map((item) => item.code)).toEqual([457, 458]);
    expect(byCode(457)).toBeUndefined();
    expect(byCode(458)).toBeUndefined();
  });

  it('a migração versionada é exatamente a que o script gera', () => {
    expect(readFileSync(CATALOG_MIGRATION_FILE, 'utf8').replaceAll('\r\n', '\n')).toBe(
      buildCatalogMigration(file),
    );
  });

  it('escapa aspas no SQL', () => {
    const food = { ...catalog[0]!, name: "Pão d'água", fiber: null };
    const sql = catalogMigrationSql([food], normalizeSearch);
    expect(sql).toContain("'Pão d''água', 'pao d''agua'");
    expect(sql).toContain(', NULL)');
  });

  it('não aceita item da TACO sem macros quando a regra o escolheria', () => {
    const fake: TacoItem = { ...items[0]!, kcal: null };
    expect(selectCatalog([fake])).toEqual([]);
  });
});

describe('catálogo no banco', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => ctx.close());

  it('as migrações carregam os 148 itens oficiais nas 5 categorias', async () => {
    const rows = await ctx.database.sql<{ category: string; n: number }[]>`
      select category, count(*)::int as n from foods where source = 'taco' group by category`;
    expect(rows.reduce((sum, row) => sum + row.n, 0)).toBe(148);
    expect(rows.map((row) => row.category).sort()).toEqual([...FOOD_CATEGORIES].sort());
    const [rice] = await ctx.database.sql<{ search_name: string; kcal_100: string }[]>`
      select search_name, kcal_100 from foods where source = 'taco' and source_code = '3'`;
    expect(rice).toEqual({ search_name: 'arroz, tipo 1, cozido', kcal_100: '128.26' });
  });
});

/** Zip mínimo em memória, para testar o leitor. */
function zipWith(files: Record<string, string>, method: 0 | 8 = 8): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = Buffer.from(content, 'utf8');
    const data = method === 8 ? deflateRawSync(raw) : raw;
    const nameBuffer = Buffer.from(name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuffer.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuffer.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuffer, data);
    centrals.push(central, nameBuffer);
    offset += local.length + nameBuffer.length + data.length;
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}
