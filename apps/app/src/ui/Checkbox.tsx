import { Check } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, minTouchTarget, radius, space } from '../theme';
import { Text } from './Text';

export interface CheckboxProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  error?: string;
}

/** Caixa de marcação acessível; o rótulo inteiro é área de toque. */
export function Checkbox({ label, checked, onChange, disabled = false, error }: CheckboxProps) {
  return (
    <View style={styles.wrapper}>
      <Pressable
        onPress={() => onChange(!checked)}
        disabled={disabled}
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityHint={error}
        aria-checked={checked}
        aria-disabled={disabled}
        style={[styles.row, disabled && styles.disabled]}
      >
        <View
          style={[
            styles.box,
            checked && styles.boxChecked,
            error ? { borderColor: colors.danger } : undefined,
          ]}
        >
          {checked && <Check size={18} color={colors.textOnPrimary} strokeWidth={3} />}
        </View>
        <Text style={styles.label}>{label}</Text>
      </Pressable>
      {error && (
        <Text variant="caption" tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: space.xs / 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: minTouchTarget },
  box: {
    width: 26,
    height: 26,
    borderRadius: radius.md / 2,
    borderWidth: 2,
    borderColor: colors.textMuted,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxChecked: { backgroundColor: colors.primaryStrong, borderColor: colors.primaryStrong },
  label: { flex: 1 },
  disabled: { opacity: 0.5 },
});
