import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { messages } from '../../i18n/pt-BR';
import { colors, minTouchTarget, radius, shadow, space } from '../../theme';
import { Button, Text } from '../../ui';
import { monthGrid, monthOf, parseMonth, shiftMonth } from './calendar';

const t = messages.diary;

export interface CalendarModalProps {
  visible: boolean;
  /** Dia mostrado agora (aaaa-mm-dd). */
  date: string;
  /** Hoje (aaaa-mm-dd): dias depois dele ficam bloqueados. */
  today: string;
  onSelect: (date: string) => void;
  onClose: () => void;
}

/** Calendário do mês para ir direto a um dia (H12). Igual no celular e na web. */
export function CalendarModal({ visible, date, today, onSelect, onClose }: CalendarModalProps) {
  const [month, setMonth] = useState(monthOf(date));
  const { year, month: monthNumber } = parseMonth(month);
  const monthName = t.months[monthNumber - 1]!;
  const atCurrentMonth = month >= monthOf(today);

  // Ao abrir de novo, volta para o mês do dia mostrado.
  const [lastDate, setLastDate] = useState(date);
  if (date !== lastDate) {
    setLastDate(date);
    setMonth(monthOf(date));
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessible={false}>
        {/* O Pressable de dentro impede que o toque no calendário feche o modal. */}
        <Pressable style={styles.dialog} accessibilityViewIsModal onPress={() => undefined}>
          <Text variant="heading" accessibilityRole="header">
            {t.calendarTitle}
          </Text>
          <View style={styles.monthRow}>
            <MonthArrow
              label={t.previousMonth}
              onPress={() => setMonth(shiftMonth(month, -1))}
              direction="prev"
            />
            <Text variant="bodyStrong" style={styles.monthName} accessibilityLiveRegion="polite">
              {`${monthName[0]!.toUpperCase()}${monthName.slice(1)} de ${year}`}
            </Text>
            <MonthArrow
              label={t.nextMonth}
              onPress={() => setMonth(shiftMonth(month, 1))}
              direction="next"
              disabled={atCurrentMonth}
            />
          </View>
          <View style={styles.week}>
            {t.weekdays.map((letter, index) => (
              <Text
                key={t.weekdaysFull[index]}
                variant="caption"
                style={styles.weekday}
                accessibilityLabel={t.weekdaysFull[index]}
              >
                {letter}
              </Text>
            ))}
          </View>
          {monthGrid(month).map((week, row) => (
            <View key={row} style={styles.week}>
              {week.map((cell, column) => {
                if (!cell) return <View key={column} style={styles.day} />;
                const future = cell.date > today;
                const selected = cell.date === date;
                const isToday = cell.date === today;
                return (
                  <Pressable
                    key={cell.date}
                    onPress={() => onSelect(cell.date)}
                    disabled={future}
                    accessibilityRole="button"
                    accessibilityLabel={`${isToday ? `${t.today}, ` : ''}${t.dayLabel(cell.day, monthName, year)}`}
                    accessibilityState={{ disabled: future, selected }}
                    style={({ pressed }) => [
                      styles.day,
                      isToday && styles.today,
                      selected && styles.selected,
                      pressed && styles.pressed,
                      future && styles.future,
                    ]}
                  >
                    <Text
                      variant={selected || isToday ? 'bodyStrong' : 'body'}
                      style={selected ? styles.selectedText : undefined}
                    >
                      {cell.day}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
          <View style={styles.actions}>
            <Button label={messages.common.cancel} variant="ghost" onPress={onClose} />
            {date !== today && (
              <Button label={t.goToday} variant="secondary" onPress={() => onSelect(today)} />
            )}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function MonthArrow({
  label,
  onPress,
  direction,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  direction: 'prev' | 'next';
  disabled?: boolean;
}) {
  const Icon = direction === 'prev' ? ChevronLeft : ChevronRight;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={[styles.arrow, disabled && styles.future]}
    >
      <Icon size={24} color={disabled ? colors.textMuted : colors.primaryStrong} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.sm,
  },
  dialog: {
    backgroundColor: colors.surface,
    borderRadius: radius.md * 1.5,
    padding: space.sm,
    gap: space.xs,
    width: '100%',
    maxWidth: 380,
    ...shadow.card,
  },
  monthRow: { flexDirection: 'row', alignItems: 'center' },
  monthName: { flex: 1, textAlign: 'center' },
  arrow: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  weekday: { width: minTouchTarget, textAlign: 'center' },
  day: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  today: { borderWidth: 2, borderColor: colors.secondary },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  selectedText: { color: colors.textOnPrimary },
  pressed: { backgroundColor: colors.primarySoft },
  future: { opacity: 0.35 },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: space.xs,
    marginTop: space.xs,
  },
});
