import { useWindowDimensions } from 'react-native';
import { MAX_FONT_SCALE } from './Text';

/** Abaixo disto (em "pontos de texto"), cabeçalhos trocam rótulos por ícones. */
export const NARROW_WIDTH = 380;

/**
 * Largura útil para texto: a tela dividida pela ampliação de fonte do sistema (com o mesmo
 * teto do Text). Um celular de 360 pt com fonte 1,3× tem espaço de um de 277 pt.
 */
export function textWidth(width: number, fontScale: number): number {
  return width / Math.min(Math.max(fontScale, 1), MAX_FONT_SCALE);
}

export function useNarrow(): boolean {
  const { width, fontScale } = useWindowDimensions();
  return textWidth(width, fontScale) < NARROW_WIDTH;
}
