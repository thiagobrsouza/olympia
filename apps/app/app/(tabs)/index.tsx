import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { VerifyEmailBanner } from '../../src/features/auth/VerifyEmailBanner';
import { HealthStatus } from '../../src/features/health/HealthStatus';
import { messages } from '../../src/i18n/pt-BR';
import { colors, fonts, fontSizes, space } from '../../src/theme';

// Início provisório: prova o caminho tela → API → banco. O painel do dia chega na Fase 6.
export default function HomeScreen() {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <VerifyEmailBanner />
        <Image
          source={require('../../assets/brand/logo.svg')}
          style={styles.logo}
          contentFit="contain"
          accessibilityLabel={messages.appName}
        />
        <Text style={styles.title} accessibilityRole="header">
          {messages.appName}
        </Text>
        <Text style={styles.tagline}>{messages.tagline}</Text>
        <HealthStatus />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.md,
    gap: space.sm,
  },
  logo: { width: 96, height: 96 },
  title: { fontFamily: fonts.titleBold, fontSize: fontSizes.xxl, color: colors.text },
  tagline: {
    fontFamily: fonts.body,
    fontSize: fontSizes.md,
    color: colors.textMuted,
    textAlign: 'center',
    marginBottom: space.sm,
  },
});
