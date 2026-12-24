import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, shadow, space } from '../theme';
import { Text } from './Text';

export interface CardProps {
  title?: string;
  /** Faixa colorida no topo: o painel alterna as duas cores da marca (ADR-036). */
  accent?: 'primary' | 'secondary';
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Cartão com sombra suave e cantos arredondados. */
export function Card({ title, accent, children, style, testID }: CardProps) {
  return (
    <View
      style={[
        styles.card,
        accent && {
          borderTopWidth: 4,
          borderTopColor: accent === 'primary' ? colors.primary : colors.secondary,
        },
        style,
      ]}
      testID={testID}
    >
      {title && <Text variant="heading">{title}</Text>}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
    gap: space.sm,
    ...shadow.card,
  },
});
