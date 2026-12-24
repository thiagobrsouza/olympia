import { useRouter } from 'expo-router';
import {
  History,
  KeyRound,
  LogOut,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import { colors, space } from '../../theme';
import { Button, Card, PageHeader, Text } from '../../ui';
import { CheckInBanner } from '../check-in/CheckInBanner';
import { useSession } from '../session/session';
import { formatNumber } from './format';
import { useProfile } from './useProfile';

const t = messages.profile;

/** Perfil (Minhas informações): resumo, dados e metas, check-in, histórico e "Sair" (H02, H05, H06, H16). */
export function ProfileScreen() {
  const router = useRouter();
  const { session, signOut } = useSession();
  const { state } = useProfile({ reloadOnFocus: true });
  const [leaving, setLeaving] = useState(false);
  const user = session.status === 'signedIn' ? session.user : null;
  const profile = state.status === 'ready' ? state.profile : null;

  async function leave() {
    setLeaving(true);
    await signOut();
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <PageHeader title={messages.nav.profile} />
        {profile?.checkInDue && <CheckInBanner onPress={() => router.push('/profile/check-in')} />}
        {user && (
          <Card>
            <Text variant="heading">{user.name}</Text>
            <Text tone="muted">{user.email}</Text>
            {profile?.goal && <Text>{`${t.goal}: ${t.goals[profile.goal].label}`}</Text>}
          </Card>
        )}
        {profile?.targets && (
          <Card title={t.dailyTargets}>
            <View style={styles.summary}>
              <Text>{`${formatNumber(profile.targets.kcal)} ${t.units.kcal}`}</Text>
              <Text tone="muted">
                {`${t.targets.proteinG} ${formatNumber(profile.targets.proteinG)} ${t.units.g} · ${t.targets.carbsG} ${formatNumber(profile.targets.carbsG)} ${t.units.g} · ${t.targets.fatG} ${formatNumber(profile.targets.fatG)} ${t.units.g}`}
              </Text>
              <Text tone="muted">{`${t.targets.waterMl} ${formatNumber(profile.targets.waterMl)} ${t.units.ml}`}</Text>
            </View>
          </Card>
        )}
        <Button
          label={t.myData}
          icon={SlidersHorizontal}
          variant="secondary"
          onPress={() => router.push('/profile/data')}
          fullWidth
        />
        <Button
          label={messages.access.entry}
          icon={KeyRound}
          variant="secondary"
          onPress={() => router.push('/profile/access')}
          fullWidth
        />
        <Button
          label={messages.checkIn.start}
          icon={Scale}
          variant="secondary"
          onPress={() => router.push('/profile/check-in')}
          fullWidth
        />
        <Button
          label={messages.checkIn.history}
          icon={History}
          variant="secondary"
          onPress={() => router.push('/profile/history')}
          fullWidth
        />
        <Button
          label={messages.privacy.entry}
          icon={ShieldCheck}
          variant="secondary"
          onPress={() => router.push('/profile/privacy')}
          fullWidth
        />
        <Button
          label={leaving ? messages.auth.signingOut : messages.auth.signOut}
          icon={LogOut}
          variant="ghost"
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
  summary: { gap: space.xs / 2 },
});
