import { Construction } from 'lucide-react-native';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import { colors, space } from '../../theme';
import { EmptyState, PageHeader } from '../../ui';

/** Tela provisória para rotas cuja funcionalidade chega em fases seguintes. */
export function ComingSoon({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <PageHeader title={title} subtitle={subtitle} />
        <EmptyState
          icon={Construction}
          title={messages.comingSoon.title}
          description={messages.comingSoon.description}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: {
    padding: space.md,
    gap: space.lg,
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
  },
});
