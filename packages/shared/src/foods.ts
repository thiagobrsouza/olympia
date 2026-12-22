// Alimentos (H07, H08): categorias do catálogo oficial e validação dos alimentos próprios.
import { z } from 'zod';

export const FOOD_CATEGORIES = [
  'fruits',
  'tubers_grains',
  'prepared_carbs',
  'proteins_eggs',
  'dairy',
] as const;
export type FoodCategory = (typeof FOOD_CATEGORIES)[number];

export const FOOD_UNITS = ['g', 'ml'] as const;
export type FoodUnit = (typeof FOOD_UNITS)[number];

/** Texto para busca: minúsculo, sem acento e com espaços normalizados. */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
