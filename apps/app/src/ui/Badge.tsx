import { StyleSheet, View } from 'react-native';
import { colors, radius, space } from '../theme';
import { Text } from './Text';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'primary';

const toneColor: Record<BadgeTone, string> = {
  neutral: colors.textMuted,
  success: colors.success,
  warning: colors.warning,
  danger: colors.danger,
  info: colors.info,
  primary: colors.primaryStrong,
};

/** Selo de status: texto colorido sobre fundo claro com borda da mesma cor (contraste ≥ 4,5:1). */
export function Badge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const color = toneColor[tone];
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <Text variant="label" nowrap style={{ color }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    flexShrink: 0,
    borderWidth: 1,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    paddingHorizontal: space.xs + 4,
    paddingVertical: 2,
  },
});
