/** Largura a partir da qual a web troca a barra de abas inferior pela lateral (03-design). */
export const SIDEBAR_MIN_WIDTH = 1024;

export function usesSidebar(platform: string, width: number): boolean {
  return platform === 'web' && width >= SIDEBAR_MIN_WIDTH;
}
