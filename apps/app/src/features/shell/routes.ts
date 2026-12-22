import type { Href } from 'expo-router';

/**
 * Caminho do Início ((tabs)/index). O gerador de rotas tipadas do Expo Router
 * (SDK 58) lista essa rota como "/index", mas a URL real é "/" (coberto pelos
 * testes de navegação). Por isso a conversão fica centralizada aqui.
 */
export const HOME_HREF = '/' as Href;
