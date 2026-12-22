import { CircleAlert, Sprout, type LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { messages } from '../i18n/pt-BR';
import { colors, radius, space } from '../theme';
import { Button } from './Button';
import { Text } from './Text';

/** Estado "carregando" com texto para leitores de tela. */
export function Loading({ label = messages.common.loading }: { label?: string }) {
  return (
    <View style={styles.center} accessibilityRole="progressbar" accessibilityLabel={label}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text variant="caption">{label}</Text>
    </View>
  );
}

export interface EmptyStateProps {
  title?: string;
  description?: string;
  icon?: LucideIcon;
  action?: { label: string; onPress: () => void };
}

/** Estado vazio com ilustração e orientação do que fazer (03-design). */
export function EmptyState({
  title = messages.ui.emptyTitle,
  description,
  icon: Icon = Sprout,
  action,
}: EmptyStateProps) {
  return (
    <View style={styles.center}>
      <View style={styles.illustration}>
        <Icon size={40} color={colors.primary} />
      </View>
      <Text variant="heading" style={styles.centerText}>
        {title}
      </Text>
      {description && (
        <Text tone="muted" style={styles.centerText}>
          {description}
        </Text>
      )}
      {action && (
        <View style={styles.action}>
          <Button label={action.label} onPress={action.onPress} />
        </View>
      )}
    </View>
  );
}

export interface ErrorStateProps {
  message?: string;
  onRetry?: () => void;
}

/** Estado de erro com ação para tentar de novo (03-design). */
export function ErrorState({ message = messages.ui.genericError, onRetry }: ErrorStateProps) {
  return (
    <View style={styles.center}>
      <View style={[styles.illustration, styles.errorIllustration]}>
        <CircleAlert size={40} color={colors.danger} />
      </View>
      <Text variant="heading" style={styles.centerText}>
        {messages.ui.errorTitle}
      </Text>
      <Text tone="muted" style={styles.centerText} accessibilityRole="alert">
        {message}
      </Text>
      {onRetry && (
        <View style={styles.action}>
          <Button label={messages.common.tryAgain} onPress={onRetry} variant="secondary" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', gap: space.sm, padding: space.md },
  centerText: { textAlign: 'center', maxWidth: 360 },
  action: { alignItems: 'center', alignSelf: 'stretch' },
  illustration: {
    width: 88,
    height: 88,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorIllustration: { backgroundColor: colors.dangerSoft },
});
