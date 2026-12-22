import { LogOut } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import { colors, space } from '../../theme';
import { Button, Card, EmptyState, PageHeader, Text } from '../../ui';
import { useSession } from '../session/session';

/** Perfil provisório: dados da conta e "Sair" (H02). O restante chega na Fase 4. */
export function ProfileScreen() {
  const { session, signOut } = useSession();
  const [leaving, setLeaving] = useState(false);
  const user = session.status === 'signedIn' ? session.user : null;

  async function leave() {
    setLeaving(true);
    await signOut();
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <PageHeader title={messages.nav.profile} />
        {user && (
          <Card>
            <Text variant="heading">{user.name}</Text>
            <Text tone="muted">{user.email}</Text>
          </Card>
        )}
        <EmptyState
          title={messages.comingSoon.title}
          description={messages.comingSoon.description}
        />
        <Button
          label={leaving ? messages.auth.signingOut : messages.auth.signOut}
          icon={LogOut}
          variant="secondary"
          onPress={leave}
          loading={leaving}
          fullWidth
        />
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
});
