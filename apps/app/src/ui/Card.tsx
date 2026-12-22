import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, shadow, space } from '../theme';
import { Text } from './Text';

export interface CardProps {
  title?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Cartão com sombra suave e cantos arredondados. */
export function Card({ title, children, style, testID }: CardProps) {
  return (
    <View style={[styles.card, style]} testID={testID}>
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
