import { Check, ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { messages } from '../i18n/pt-BR';
import { colors, minTouchTarget, radius, shadow, space } from '../theme';
import { Text } from './Text';

export interface SelectOption<T extends string> {
  label: string;
  value: T;
  description?: string;
}

export interface SelectProps<T extends string> {
  label: string;
  value: T | null;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  error?: string;
  disabled?: boolean;
}

/** Seleção: abre uma lista em modal (funciona igual no celular e na web). */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder = messages.ui.selectPlaceholder,
  error,
  disabled = false,
}: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

  return (
    <View style={styles.container}>
      <Text variant="label">{label}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? placeholder}`}
        accessibilityHint={error}
        aria-disabled={disabled}
        aria-expanded={open}
        style={[
          styles.trigger,
          { borderColor: error ? colors.danger : colors.border },
          disabled && styles.disabled,
        ]}
      >
        <Text tone={selected ? 'default' : 'muted'} style={styles.triggerText}>
          {selected?.label ?? placeholder}
        </Text>
        <ChevronDown size={20} color={colors.textMuted} />
      </Pressable>
      {error && (
        <Text variant="caption" tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      )}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          style={styles.backdrop}
          onPress={() => setOpen(false)}
          accessibilityLabel={messages.common.close}
        >
          <View style={styles.sheet} accessibilityViewIsModal>
            <Text variant="heading" style={styles.sheetTitle}>
              {label}
            </Text>
            <FlatList
              data={options}
              keyExtractor={(option) => option.value}
              renderItem={({ item }) => {
                const isSelected = item.value === value;
                return (
                  <Pressable
                    onPress={() => {
                      onChange(item.value);
                      setOpen(false);
                    }}
                    accessibilityRole="radio"
                    accessibilityLabel={item.label}
                    aria-selected={isSelected}
                    aria-checked={isSelected}
                    style={({ pressed }) => [styles.option, pressed && styles.optionPressed]}
                  >
                    <View style={styles.optionText}>
                      <Text variant={isSelected ? 'bodyStrong' : 'body'}>{item.label}</Text>
                      {item.description && <Text variant="caption">{item.description}</Text>}
                    </View>
                    {isSelected && <Check size={20} color={colors.primaryStrong} />}
                  </Pressable>
                );
              }}
            />
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.xs / 2, alignSelf: 'stretch' },
  trigger: {
    minHeight: minTouchTarget + 4,
    borderWidth: 1,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  triggerText: { flex: 1 },
  disabled: { opacity: 0.5 },
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.md * 2,
    borderTopRightRadius: radius.md * 2,
    padding: space.md,
    width: '100%',
    maxWidth: 560,
    maxHeight: '70%',
    ...shadow.card,
  },
  sheetTitle: { marginBottom: space.xs },
  option: {
    minHeight: minTouchTarget + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  optionPressed: { backgroundColor: colors.bg },
  optionText: { flex: 1 },
});
