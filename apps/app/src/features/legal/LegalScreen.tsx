import { TERMS_VERSION } from '@olympia/shared';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import { colors, space } from '../../theme';
import { Badge, PageHeader, Text } from '../../ui';
import type { LegalSection } from './texts';

/** Texto legal versionado (Termos de Uso ou Política de Privacidade). */
export function LegalScreen({ title, sections }: { title: string; sections: LegalSection[] }) {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <PageHeader
          title={title}
          subtitle={messages.legal.version(TERMS_VERSION)}
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/login'))}
        />
        <Badge label={messages.legal.draftNotice} tone="warning" />
        {sections.map((section) => (
          <View key={section.title} style={styles.section}>
            <Text variant="heading">{section.title}</Text>
            {section.paragraphs.map((paragraph) => (
              <Text key={paragraph}>{paragraph}</Text>
            ))}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: {
    padding: space.md,
    gap: space.md,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  section: { gap: space.xs },
});
