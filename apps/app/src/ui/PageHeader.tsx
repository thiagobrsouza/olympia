import { ArrowLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { messages } from '../i18n/pt-BR';
import { colors, minTouchTarget, space } from '../theme';
import { Text } from './Text';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  actions?: ReactNode;
}

/**
 * Cabeçalho de página: voltar (opcional), título, subtítulo e ações. Se as ações não cabem ao
 * lado do título (celular estreito, fonte ampliada), descem para a linha de baixo: o título
 * nunca é espremido.
 */
export function PageHeader({ title, subtitle, onBack, actions }: PageHeaderProps) {
  return (
    <View style={styles.container}>
      {onBack && (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={messages.common.back}
          style={styles.back}
          hitSlop={8}
        >
          <ArrowLeft size={24} color={colors.text} />
        </Pressable>
      )}
      <View style={styles.texts}>
        <Text variant="title">{title}</Text>
        {subtitle && <Text variant="caption">{subtitle}</Text>}
      </View>
      {actions && <View style={styles.actions}>{actions}</View>}
    </View>
  );
}

/** Espaço mínimo do título antes de as ações descerem de linha. */
const TITLE_MIN_WIDTH = 200;

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.xs,
  },
  back: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flexGrow: 1, flexShrink: 1, flexBasis: TITLE_MIN_WIDTH },
  actions: { flexDirection: 'row', gap: space.xs },
});
