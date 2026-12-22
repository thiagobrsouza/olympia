import { contrastRatio } from './contrast';
import { colors } from './tokens';

describe('contraste dos tokens (WCAG 2.2 AA)', () => {
  const textPairs: [string, string, string][] = [
    ['texto sobre o fundo', colors.text, colors.bg],
    ['texto de apoio sobre o fundo', colors.textMuted, colors.bg],
    ['texto de apoio sobre superfície', colors.textMuted, colors.surface],
    ['texto branco no botão primário', colors.textOnPrimary, colors.primaryStrong],
    ['link laranja sobre o fundo', colors.primaryStrong, colors.bg],
    ['sucesso sobre superfície', colors.success, colors.surface],
    ['aviso sobre superfície', colors.warning, colors.surface],
    ['erro sobre superfície', colors.danger, colors.surface],
    ['informação sobre superfície', colors.info, colors.surface],
  ];

  it.each(textPairs)('%s atinge 4,5:1', (_name, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('a cor da marca atinge 3:1 (elementos grandes e gráficos)', () => {
    expect(contrastRatio(colors.primary, colors.surface)).toBeGreaterThanOrEqual(3);
  });

  it('calcula o contraste máximo (preto × branco = 21:1)', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  });

  it('recusa cores inválidas', () => {
    expect(() => contrastRatio('laranja', '#FFFFFF')).toThrow('Cor inválida');
  });
});
