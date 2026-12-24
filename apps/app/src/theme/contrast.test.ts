import { contrastRatio } from './contrast';
import { chartColors, colors } from './tokens';

describe('contraste dos tokens (WCAG 2.2 AA)', () => {
  const textPairs: [string, string, string][] = [
    ['texto sobre o fundo', colors.text, colors.bg],
    ['texto de apoio sobre o fundo', colors.textMuted, colors.bg],
    ['texto de apoio sobre superfície', colors.textMuted, colors.surface],
    ['texto branco no botão primário', colors.textOnPrimary, colors.primary],
    ['vermelho principal sobre o fundo', colors.primary, colors.bg],
    ['link vermelho sobre o fundo', colors.primaryStrong, colors.bg],
    ['texto branco no botão secundário', colors.textOnPrimary, colors.secondaryStrong],
    ['texto verde sobre o fundo', colors.secondaryStrong, colors.bg],
    ['sucesso sobre superfície', colors.success, colors.surface],
    ['aviso sobre superfície', colors.warning, colors.surface],
    ['erro sobre superfície', colors.danger, colors.surface],
    ['informação sobre superfície', colors.info, colors.surface],
  ];

  it.each(textPairs)('%s atinge 4,5:1', (_name, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(Object.entries(chartColors))('a cor de gráfico %s atinge 3:1 sobre branco', (_n, c) => {
    expect(contrastRatio(c, colors.surface)).toBeGreaterThanOrEqual(3);
  });

  it('calcula o contraste máximo (preto × branco = 21:1)', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  });

  it('recusa cores inválidas', () => {
    expect(() => contrastRatio('laranja', '#FFFFFF')).toThrow('Cor inválida');
  });
});
