import { parseNutritionLabel } from './nutritionLabel';

/** Tabela no padrão atual (RDC 429/2020): colunas 100 g, porção e %VD. */
const NEW_FORMAT = [
  'INFORMAÇÃO NUTRICIONAL',
  'Porções por embalagem: 10',
  'Porção: 30 g (1 xícara)',
  '100 g 30 g %VD*',
  'Valor energético (kcal) 380 114 6',
  'Carboidratos totais (g) 75 23 8',
  'Açúcares totais (g) 12 3,6',
  'Proteínas (g) 7,5 2,3 5',
  'Gorduras totais (g) 5,0 1,5 2',
  'Gorduras saturadas (g) 1,2 0,4 2',
  'Fibras alimentares (g) 6,0 1,8 7',
  'Sódio (mg) 400 120 6',
];

/** Tabela antiga: só a porção e o %VD. */
const OLD_FORMAT = [
  'INFORMAÇÃO NUTRICIONAL',
  'Porção de 200 ml (1 copo)',
  'Quantidade por porção %VD(*)',
  'Valor energético 120 kcal = 504 kJ 6%',
  'Carboidratos 9,6 g 3%',
  'Proteínas 6,4 g 9%',
  'Gorduras totais 6,0 g 11%',
  'Gorduras saturadas 3,8 g 17%',
  'Fibra alimentar 0 g 0%',
  'Sódio 130 mg 5%',
];

describe('leitura da tabela nutricional (H21)', () => {
  it('padrão atual: usa a coluna de 100 g e a porção', () => {
    expect(parseNutritionLabel(NEW_FORMAT)).toEqual({
      unit: 'g',
      servingSize: 30,
      kcal100: 380,
      carbs100: 75,
      protein100: 7.5,
      fat100: 5,
      fiber100: 6,
    });
  });

  it('padrão antigo: converte os valores da porção para 100', () => {
    expect(parseNutritionLabel(OLD_FORMAT)).toEqual({
      unit: 'ml',
      servingSize: 200,
      kcal100: 60,
      carbs100: 4.8,
      protein100: 3.2,
      fat100: 3,
      fiber100: 0,
    });
  });

  it('não confunde gorduras totais com saturadas nem trans', () => {
    const lines = [
      'Porção 100 g',
      'Gorduras saturadas 9 g',
      'Gorduras trans 0 g',
      'Gorduras totais 12 g',
    ];
    expect(parseNutritionLabel(lines)?.fat100).toBe(12);
  });

  it('aceita "lipídios" e "energia" e o texto em linhas quebradas pela câmera', () => {
    const lines = [
      'Porção: 50 g',
      'Energia 200 kcal\nProteínas 10 g',
      'Lipídios 4 g',
      'Carboidratos 30 g',
    ];
    expect(parseNutritionLabel(lines)).toEqual({
      unit: 'g',
      servingSize: 50,
      kcal100: 400,
      protein100: 20,
      fat100: 8,
      carbs100: 60,
    });
  });

  it('arredonda para uma casa decimal', () => {
    const lines = ['Porção 30 g', 'Valor energético 100 kcal', 'Proteínas 1 g'];
    expect(parseNutritionLabel(lines)).toMatchObject({ kcal100: 333.3, protein100: 3.3 });
  });

  it('sem porção mas com a coluna de 100 g, mantém a porção em branco', () => {
    const lines = [
      '100 g',
      'Valor energético (kcal) 52',
      'Proteínas (g) 0,3',
      'Carboidratos (g) 14',
    ];
    expect(parseNutritionLabel(lines)).toEqual({ kcal100: 52, protein100: 0.3, carbs100: 14 });
  });

  it('pré-preenche o que conseguiu ler, mesmo incompleto', () => {
    const lines = ['Porção: 25 g', '100 g 25 g %VD', 'Valor energético (kcal) 400 100 5'];
    expect(parseNutritionLabel(lines)).toEqual({ unit: 'g', servingSize: 25, kcal100: 400 });
  });

  it('sem calorias nem macros, a leitura falha', () => {
    expect(parseNutritionLabel(['Ingredientes: farinha, açúcar', 'Porção: 30 g'])).toBeNull();
    expect(parseNutritionLabel([])).toBeNull();
  });

  it('sem porção nem coluna de 100, não dá para saber a base: falha', () => {
    expect(parseNutritionLabel(['Valor energético 120 kcal', 'Proteínas 3 g'])).toBeNull();
  });
});
