import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { colors, minTouchTarget, radius, space } from '../theme';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  /** Só o ícone (telas estreitas); o texto continua para leitores de tela. Exige `icon`. */
  iconOnly?: boolean;
  accessibilityHint?: string;
  testID?: string;
}

const palette: Record<ButtonVariant, { bg: string; fg: string; border: string }> = {
  primary: { bg: colors.primary, fg: colors.textOnPrimary, border: colors.primary },
  secondary: {
    bg: colors.secondaryStrong,
    fg: colors.textOnPrimary,
    border: colors.secondaryStrong,
  },
  ghost: { bg: 'transparent', fg: colors.primaryStrong, border: 'transparent' },
  danger: { bg: colors.danger, fg: colors.textOnPrimary, border: colors.danger },
};

/** Botão grande e arredondado (modelo "Acolhedor"), com estados de carregando e desabilitado. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  icon: Icon,
  loading = false,
  disabled = false,
  fullWidth = false,
  iconOnly = false,
  accessibilityHint,
  testID,
}: ButtonProps) {
  const showLabel = !(iconOnly && Icon);
  const { bg, fg, border } = palette[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      aria-disabled={inactive}
      aria-busy={loading}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: bg, borderColor: border },
        fullWidth && styles.fullWidth,
        !showLabel && styles.iconOnly,
        pressed && !inactive && styles.pressed,
        inactive && styles.inactive,
      ]}
    >
      <View style={styles.content}>
        {loading ? <ActivityIndicator color={fg} /> : Icon && <Icon color={fg} size={20} />}
        {showLabel && (
          <Text variant="bodyStrong" style={[styles.label, { color: fg }]}>
            {label}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: Math.max(minTouchTarget, 48),
    borderRadius: radius.md,
    borderWidth: 2,
    paddingHorizontal: space.md,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  fullWidth: { alignSelf: 'stretch' },
  iconOnly: { paddingHorizontal: space.sm, minWidth: Math.max(minTouchTarget, 48) },
  content: { flexDirection: 'row', alignItems: 'center', gap: space.xs, maxWidth: '100%' },
  label: { textAlign: 'center', flexShrink: 1 },
  pressed: { opacity: 0.85 },
  inactive: { opacity: 0.5 },
});
