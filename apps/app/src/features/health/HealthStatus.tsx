import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { messages } from '../../i18n/pt-BR';
import { colors, fonts, fontSizes, minTouchTarget, radius, shadow, space } from '../../theme';
import { useApiHealth } from './useApiHealth';

const t = messages.health;

export function HealthStatus({ baseUrl }: { baseUrl?: string }) {
  const { state, retry } = useApiHealth(baseUrl);

  return (
    <View style={styles.card} accessibilityRole="summary">
      <Text style={styles.title} accessibilityRole="header">
        {t.title}
      </Text>
      {state.status === 'loading' && (
        <View style={styles.row}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.muted}>{t.checking}</Text>
        </View>
      )}
      {state.status === 'ok' && <Text style={[styles.message, styles.success]}>{t.allGood}</Text>}
      {(state.status === 'db-down' || state.status === 'unreachable') && (
        <>
          <Text style={[styles.message, styles.danger]} accessibilityRole="alert">
            {state.status === 'db-down' ? t.dbDown : t.unreachable}
          </Text>
          <Pressable
            onPress={retry}
            accessibilityRole="button"
            style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
          >
            <Text style={styles.buttonText}>{messages.common.tryAgain}</Text>
          </Pressable>
        </>
      )}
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
    width: '100%',
    maxWidth: 420,
    ...shadow.card,
  },
  title: { fontFamily: fonts.title, fontSize: fontSizes.lg, color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  muted: { fontFamily: fonts.body, fontSize: fontSizes.md, color: colors.textMuted },
  message: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.md },
  success: { color: colors.success },
  danger: { color: colors.danger },
  button: {
    minHeight: minTouchTarget,
    borderRadius: radius.md,
    backgroundColor: colors.primaryStrong,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
  },
  buttonPressed: { opacity: 0.85 },
  buttonText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: fontSizes.md,
    color: colors.textOnPrimary,
  },
});
