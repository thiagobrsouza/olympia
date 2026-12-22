import { GOALS, type Goal } from '@olympia/shared';
import { Pressable, StyleSheet, View } from 'react-native';
import { messages } from '../../i18n/pt-BR';
import { colors, minTouchTarget, radius, space } from '../../theme';
import { Text } from '../../ui';

const t = messages.profile;

/** Quatro cartões de objetivo (H06), escolha única. */
export function GoalPicker({
  value,
  onChange,
  error,
}: {
  value: Goal | null;
  onChange: (goal: Goal) => void;
  error?: string;
}) {
  return (
    <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={t.goal}>
      {GOALS.map((goal) => {
        const selected = goal === value;
        return (
          <Pressable
            key={goal}
            onPress={() => onChange(goal)}
            accessibilityRole="radio"
            accessibilityLabel={t.goals[goal].label}
            accessibilityHint={t.goals[goal].description}
            aria-checked={selected}
            style={[styles.card, selected && styles.selected]}
          >
            <Text variant="bodyStrong" tone={selected ? 'primary' : 'default'}>
              {t.goals[goal].label}
            </Text>
            <Text variant="caption">{t.goals[goal].description}</Text>
          </Pressable>
        );
      })}
      {error && (
        <Text variant="caption" tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  card: {
    minHeight: minTouchTarget + 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: space.sm,
    gap: space.xs / 2,
    justifyContent: 'center',
  },
  selected: {
    borderColor: colors.primaryStrong,
    borderWidth: 2,
    backgroundColor: colors.primarySoft,
  },
});
