import { shiftDate, todayInSaoPaulo } from '@olympia/shared';
import { messages } from '../../i18n/pt-BR';
import { formatBrDate } from '../profile/format';

/** "Hoje", "Ontem" ou a data no formato brasileiro. */
export function dateLabel(date: string, today: string = todayInSaoPaulo()): string {
  if (date === today) return messages.diary.today;
  if (date === shiftDate(today, -1)) return messages.diary.yesterday;
  return formatBrDate(date);
}

/** Data válida para o diário vinda da URL (inválida ou futura → hoje). */
export function diaryDateParam(value: unknown, today: string = todayInSaoPaulo()): string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && value <= today
    ? value
    : today;
}
