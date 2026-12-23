import { shiftDate, todayInSaoPaulo } from '@olympia/shared';
import { messages } from '../../i18n/pt-BR';
import { formatBrDate } from '../profile/format';

/**
 * "Hoje", "Ontem" ou a data curta: "21/12" no ano corrente, "21/12/25" nos outros. Cabe ao
 * lado de botões e valores mesmo com a fonte do celular ampliada.
 */
export function dateLabel(date: string, today: string = todayInSaoPaulo()): string {
  if (date === today) return messages.diary.today;
  if (date === shiftDate(today, -1)) return messages.diary.yesterday;
  const [year, month, day] = date.split('-');
  return year === today.slice(0, 4) ? `${day}/${month}` : `${day}/${month}/${year!.slice(2)}`;
}

/** Para leitores de tela: "Hoje", "Ontem" ou a data completa (dd/mm/aaaa). */
export function dateSpoken(date: string, today: string = todayInSaoPaulo()): string {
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
