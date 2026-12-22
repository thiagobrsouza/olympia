import { messages } from '../../i18n/pt-BR';
import type { WorkoutSet } from '../../lib/api';
import { formatNumber, parseDecimal } from '../profile/format';

const t = messages.training;

/** Novo exercício em /exercises/[id]. */
export const NEW_EXERCISE_ID = 'new';

/** Campo numérico: aceita vírgula e mantém o sinal, para a validação mostrar "negativo". */
export function parseSigned(text: string): number | undefined {
  const trimmed = text.trim();
  if (!trimmed.startsWith('-')) return parseDecimal(trimmed);
  const value = parseDecimal(trimmed.slice(1));
  return value === undefined ? Number.NaN : -value;
}

const value = (number: number | null) => (number === null ? '–' : formatNumber(number));

/** Uma série em texto: "10 × 40 kg" ou "30 min · 5 km". */
export function setText(set: WorkoutSet): string {
  if (set.reps !== null || set.loadKg !== null)
    return t.setStrength(value(set.reps), value(set.loadKg));
  return t.setCardio(value(set.durationMin), value(set.distanceKm));
}
