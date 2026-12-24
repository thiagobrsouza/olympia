import { shiftDate, todayInSaoPaulo } from '@olympia/shared';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { messages } from '../../i18n/pt-BR';
import { colors, minTouchTarget, radius, space } from '../../theme';
import { Text } from '../../ui';
import { CalendarModal } from './CalendarModal';
import { dateLabel, dateSpoken } from './dates';

const t = messages.diary;

/**
 * Setas de data (H12): volta dias à vontade, mas não passa de hoje. Tocar na data abre o
 * calendário do mês para ir direto a um dia.
 */
export function DateNav({ date, onChange }: { date: string; onChange: (date: string) => void }) {
  const today = todayInSaoPaulo();
  const atToday = date >= today;
  const [calendarOpen, setCalendarOpen] = useState(false);
  return (
    <View style={styles.row}>
      <Arrow label={t.previousDay} onPress={() => onChange(shiftDate(date, -1))} direction="prev" />
      <Pressable
        onPress={() => setCalendarOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={dateSpoken(date, today)}
        accessibilityHint={t.chooseDateHint}
        style={({ pressed }) => [styles.labelButton, pressed && styles.pressed]}
      >
        <Text
          variant="heading"
          accessibilityRole="none"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={styles.label}
        >
          {dateLabel(date, today)}
        </Text>
        <CalendarDays size={20} color={colors.primaryStrong} />
      </Pressable>
      <CalendarModal
        visible={calendarOpen}
        date={date}
        today={today}
        onClose={() => setCalendarOpen(false)}
        onSelect={(chosen) => {
          setCalendarOpen(false);
          if (chosen !== date) onChange(chosen);
        }}
      />
      <Arrow
        label={t.nextDay}
        onPress={() => onChange(shiftDate(date, 1))}
        direction="next"
        disabled={atToday}
      />
    </View>
  );
}

function Arrow({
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
      style={[styles.arrow, disabled && styles.disabled]}
    >
      <Icon size={24} color={disabled ? colors.textMuted : colors.primaryStrong} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  labelButton: {
    flex: 1,
    minHeight: minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    borderRadius: radius.md,
  },
  label: { flexShrink: 1, textAlign: 'center' },
  pressed: { backgroundColor: colors.primarySoft },
  arrow: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  disabled: { opacity: 0.4 },
});
