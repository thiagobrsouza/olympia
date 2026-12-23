import { CHECK_IN_METRICS, type CheckInMetric } from '@olympia/shared';
import { useFocusEffect, useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import type { ApiClient, CheckIn } from '../../lib/api';
import { colors, minTouchTarget, radius, space } from '../../theme';
import { Badge, Button, Card, ErrorState, Loading, PageHeader, Text } from '../../ui';
import { dateLabel, dateSpoken } from '../diary/dates';
import { formatNumber } from '../profile/format';
import { useSession } from '../session/session';
import { formatDelta } from './format';
import { WeightChart } from './WeightChart';

const t = messages.checkIn;

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; items: CheckIn[] };

function subscribe(client: ApiClient, apply: (state: State) => void) {
  let active = true;
  client.listCheckIns().then(
    (items) => active && apply({ status: 'ready', items }),
    () => active && apply({ status: 'error' }),
  );
  return () => {
    active = false;
  };
}

/** Variações de um check-in, uma linha por valor: "Peso: −2,4 kg desde o início · …". */
function deltaLines(checkIn: CheckIn): string[] {
  return CHECK_IN_METRICS.flatMap((metric: CheckInMetric) => {
    const parts = [
      checkIn.sinceFirst[metric] !== undefined &&
        t.sinceFirst(formatDelta(checkIn.sinceFirst[metric]!, metric)),
      checkIn.sincePrevious[metric] !== undefined &&
        t.sincePrevious(formatDelta(checkIn.sincePrevious[metric]!, metric)),
    ].filter((part): part is string => Boolean(part));
    return parts.length ? [`${t.metrics[metric]}: ${parts.join(' · ')}`] : [];
  });
}

/** Histórico e evolução (H16): gráfico de peso e variações por check-in. */
export function HistoryScreen() {
  const router = useRouter();
  const { client } = useSession();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const request = useMemo(() => ({ client, attempt }), [client, attempt]);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  // Recarrega ao voltar de um check-in editado.
  useFocusEffect(useCallback(() => subscribe(request.client, setState), [request]));

  const retry = () => {
    setState({ status: 'loading' });
    setAttempt((value) => value + 1);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <PageHeader title={t.history} onBack={back} />
        {state.status === 'loading' && <Loading />}
        {state.status === 'error' && <ErrorState message={t.loadError} onRetry={retry} />}
        {state.status === 'ready' && (
          <>
            <Button
              label={t.start}
              icon={Plus}
              onPress={() => router.push('/profile/check-in')}
              fullWidth
            />
            {state.items.length < 2 ? (
              <Card title={t.emptyTitle}>
                <Text tone="muted">{t.emptyDescription}</Text>
              </Card>
            ) : (
              <Card title={t.chartTitle}>
                <WeightChart points={[...state.items].reverse()} />
              </Card>
            )}
            <Card title={t.checkIns}>
              {state.items.map((checkIn) => {
                const lines = deltaLines(checkIn);
                const label = t.itemLabel(dateSpoken(checkIn.date), formatNumber(checkIn.weightKg));
                return (
                  <Pressable
                    key={checkIn.id}
                    onPress={() =>
                      router.push({ pathname: '/profile/check-in', params: { id: checkIn.id } })
                    }
                    accessibilityRole="button"
                    accessibilityLabel={[label, ...lines].join('. ')}
                    style={({ pressed }) => [styles.item, pressed && styles.pressed]}
                  >
                    <View style={styles.row}>
                      <Text variant="bodyStrong" nowrap style={styles.flex}>
                        {dateLabel(checkIn.date)}
                      </Text>
                      <Text variant="bodyStrong" nowrap>
                        {`${formatNumber(checkIn.weightKg)} kg`}
                      </Text>
                    </View>
                    {checkIn.isFirst && <Badge label={t.first} tone="info" />}
                    {lines.map((line) => (
                      <Text key={line} variant="caption">
                        {line}
                      </Text>
                    ))}
                  </Pressable>
                );
              })}
            </Card>
          </>
        )}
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
  item: {
    gap: space.xs / 2,
    minHeight: minTouchTarget,
    padding: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
});
