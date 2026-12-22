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
  accessibilityHint?: string;
  testID?: string;
}

const palette: Record<ButtonVariant, { bg: string; fg: string; border: string }> = {
  primary: { bg: colors.primaryStrong, fg: colors.textOnPrimary, border: colors.primaryStrong },
  secondary: { bg: colors.surface, fg: colors.primaryStrong, border: colors.primaryStrong },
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
  accessibilityHint,
  testID,
}: ButtonProps) {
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
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: bg, borderColor: border },
        fullWidth && styles.fullWidth,
        pressed && !inactive && styles.pressed,
        inactive && styles.inactive,
      ]}
    >
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator color={fg} accessibilityElementsHidden />
        ) : (
          Icon && <Icon color={fg} size={20} accessibilityElementsHidden />
        )}
        <Text variant="bodyStrong" style={{ color: fg }}>
          {label}
        </Text>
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
  content: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  pressed: { opacity: 0.85 },
  inactive: { opacity: 0.5 },
});
