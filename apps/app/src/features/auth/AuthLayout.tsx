import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import { colors, radius, shadow, space } from '../../theme';
import { Text } from '../../ui';

/** Moldura das telas sem login: logo, título e conteúdo centralizado (máx. 440 px na web). */
export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.brand}>
            <Image
              source={require('../../../assets/brand/logo.svg')}
              style={styles.logo}
              contentFit="contain"
              accessibilityLabel={messages.appName}
            />
            <Text variant="title">{title}</Text>
            {subtitle && (
              <Text tone="muted" style={styles.center}>
                {subtitle}
              </Text>
            )}
          </View>
          <View style={styles.card}>{children}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Mensagem de resultado do formulário (erro, sucesso ou aviso), anunciada por leitores de tela. */
export function FormAlert({
  tone,
  message,
}: {
  tone: 'danger' | 'success' | 'info';
  message: string;
}) {
  return (
    <View
      style={[styles.alert, { borderLeftColor: colors[tone] }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Text tone={tone}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: space.md,
    gap: space.md,
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  brand: { alignItems: 'center', gap: space.xs },
  logo: { width: 64, height: 64 },
  center: { textAlign: 'center' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
    gap: space.sm,
    ...shadow.card,
  },
  alert: {
    borderLeftWidth: 4,
    borderRadius: radius.md / 2,
    backgroundColor: colors.bg,
    paddingVertical: space.xs,
    paddingHorizontal: space.sm,
  },
});
