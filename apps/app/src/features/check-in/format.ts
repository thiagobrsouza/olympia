import type { CheckInMetric } from '@olympia/shared';
import { messages } from '../../i18n/pt-BR';
import { formatNumber } from '../profile/format';

const t = messages.checkIn;

/** Variação com sinal e unidade: "−2,4 kg", "+1 cm", "0 kg". */
export function formatDelta(value: number, metric: CheckInMetric): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${formatNumber(Math.abs(value))} ${t.units[metric]}`;
}
