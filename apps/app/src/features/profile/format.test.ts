import {
  formatBrDate,
  formatNumber,
  maskBrDate,
  parseBrDate,
  parseDecimal,
  toFieldText,
} from './format';

describe('datas no formato brasileiro', () => {
  it('converte ida e volta', () => {
    expect(parseBrDate(' 10/05/1996 ')).toBe('1996-05-10');
    expect(formatBrDate('1996-05-10')).toBe('10/05/1996');
  });

  it('recusa formato errado', () => {
    expect(parseBrDate('1996-05-10')).toBeNull();
    expect(parseBrDate('1/5/96')).toBeNull();
  });

  it('máscara enquanto digita', () => {
    expect(maskBrDate('1')).toBe('1');
    expect(maskBrDate('1005')).toBe('10/05');
    expect(maskBrDate('10051996999')).toBe('10/05/1996');
    expect(maskBrDate('10/05/19')).toBe('10/05/19');
  });
});

describe('números', () => {
  it('aceita vírgula ou ponto', () => {
    expect(parseDecimal('80,5')).toBe(80.5);
    expect(parseDecimal('80.5')).toBe(80.5);
    expect(parseDecimal('180')).toBe(180);
  });

  it('vazio é undefined; texto é NaN', () => {
    expect(parseDecimal('  ')).toBeUndefined();
    expect(parseDecimal('abc')).toBeNaN();
    expect(parseDecimal('8,0,1')).toBeNaN();
  });

  it('formata no padrão brasileiro', () => {
    expect(formatNumber(2759)).toBe('2.759');
    expect(toFieldText(80.5)).toBe('80,5');
    expect(toFieldText(undefined)).toBe('');
  });
});
