import { shiftDate, todayInSaoPaulo } from '@olympia/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { messages } from '../../i18n/pt-BR';
import { colors, minTouchTarget, radius, space } from '../../theme';
import { Text } from '../../ui';
import { dateLabel, dateSpoken } from './dates';

const t = messages.diary;

/** Setas de data (H12): volta dias à vontade, mas não passa de hoje. */
export function DateNav({ date, onChange }: { date: string; onChange: (date: string) => void }) {
  const today = todayInSaoPaulo();
  const atToday = date >= today;
  return (
    <View style={styles.row}>
      <Arrow label={t.previousDay} onPress={() => onChange(shiftDate(date, -1))} direction="prev" />
      <Text
        variant="heading"
        accessibilityRole="header"
        accessibilityLabel={dateSpoken(date, today)}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={styles.label}
      >
        {dateLabel(date, today)}
      </Text>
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
  label: { flex: 1, textAlign: 'center' },
  arrow: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  disabled: { opacity: 0.4 },
});
