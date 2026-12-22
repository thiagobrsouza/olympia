import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { messages } from '../i18n/pt-BR';
import { colors, fonts, fontSizes, minTouchTarget, radius, space } from '../theme';
import { Text } from './Text';

export interface TextFieldProps extends Omit<TextInputProps, 'style' | 'placeholderTextColor'> {
  label: string;
  error?: string;
  helper?: string;
  required?: boolean;
}

/** Campo de texto com rótulo visível, ajuda e erro (o erro é anunciado por leitores de tela). */
export function TextField({
  label,
  error,
  helper,
  required,
  editable = true,
  ...inputProps
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.primaryStrong : colors.border;
  return (
    <View style={styles.container}>
      <Text variant="label">
        {label}
        {required ? messages.ui.requiredSuffix : ''}
      </Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={error ?? helper}
        accessibilityState={{ disabled: !editable }}
        editable={editable}
        placeholderTextColor={colors.textMuted}
        onFocus={(event) => {
          setFocused(true);
          inputProps.onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          inputProps.onBlur?.(event);
        }}
        style={[
          styles.input,
          { borderColor },
          focused && styles.focused,
          !editable && styles.disabled,
        ]}
        {...inputProps}
      />
      {error ? (
        <Text variant="caption" tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : (
        helper && <Text variant="caption">{helper}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.xs / 2, alignSelf: 'stretch' },
  input: {
    minHeight: minTouchTarget + 4,
    borderWidth: 1,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: space.sm,
    fontFamily: fonts.body,
    fontSize: fontSizes.md,
    color: colors.text,
  },
  focused: { borderWidth: 2 },
  disabled: { backgroundColor: colors.bg, color: colors.textMuted },
});
