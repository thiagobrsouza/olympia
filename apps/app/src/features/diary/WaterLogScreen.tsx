import { WATER_SHORTCUTS_ML, waterLogInputSchema } from '@olympia/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import type { WaterLog } from '../../lib/api';
import { newId } from '../../lib/ids';
import { colors, minTouchTarget, radius, space } from '../../theme';
import { Button, Card, ErrorState, Loading, PageHeader, Text, TextField, useToast } from '../../ui';
import { zodFieldErrors } from '../auth/form';
import { formatNumber } from '../profile/format';
import { useSession } from '../session/session';
import { dateLabel, diaryDateParam } from './dates';

const t = messages.diary;
type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; items: WaterLog[]; totalMl: number };

/** Registrar água (H11): atalhos, valor livre e a lista do dia para excluir. */
export function WaterLogScreen() {
  const params = useLocalSearchParams<{ date?: string }>();
  const date = diaryDateParam(params.date);
  const router = useRouter();
  const { client } = useSession();
  const toast = useToast();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  useEffect(() => {
    let active = true;
    client.getWaterLogs(date).then(
      (day) => active && setState({ status: 'ready', ...day }),
      () => active && setState({ status: 'error' }),
    );
    return () => {
      active = false;
    };
  }, [client, date, attempt]);

  const reload = () => setAttempt((value) => value + 1);

  async function add(amountMl: number) {
    const parsed = waterLogInputSchema.safeParse({ date, amountMl });
    if (!parsed.success) {
      setError(zodFieldErrors(parsed.error).amountMl);
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      const result = await client.putWaterLog(newId(), parsed.data);
      setAmount('');
      toast.show(
        result === 'queued' ? messages.offline.queued : t.waterAdded(formatNumber(amountMl)),
      );
      reload();
    } catch {
      toast.show(t.saveError, { tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: WaterLog) {
    setBusy(true);
    try {
      await client.deleteWaterLog(item.id);
      toast.show(t.undone);
      reload();
    } catch {
      toast.show(t.saveError, { tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  const typed = Number(amount.replace(',', '.'));
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <PageHeader title={t.logWaterTitle} subtitle={dateLabel(date)} onBack={back} />
        <Card>
          <View style={styles.shortcuts}>
            {WATER_SHORTCUTS_ML.map((ml) => (
              <Button
                key={ml}
                label={t.addWater(ml)}
                variant="secondary"
                onPress={() => add(ml)}
                disabled={busy}
              />
            ))}
          </View>
          <TextField
            label={t.amountMl}
            value={amount}
            onChangeText={setAmount}
            keyboardType="number-pad"
            error={error}
          />
          <Button
            label={t.addAmount}
            onPress={() => add(amount.trim() ? typed : Number.NaN)}
            loading={busy}
            fullWidth
          />
        </Card>
        <Card title={t.dayWater}>
          {state.status === 'loading' && <Loading />}
          {state.status === 'error' && <ErrorState onRetry={reload} />}
          {state.status === 'ready' && (
            <>
              <Text variant="bodyStrong">{t.waterTotal(formatNumber(state.totalMl))}</Text>
              {state.items.length === 0 && <Text tone="muted">{t.noWater}</Text>}
              {state.items.map((item) => (
                <View key={item.id} style={styles.item}>
                  <Text style={styles.flex}>{t.waterTotal(formatNumber(item.amountMl))}</Text>
                  <Pressable
                    onPress={() => remove(item)}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityLabel={t.deleteWater(formatNumber(item.amountMl))}
                    style={styles.delete}
                  >
                    <Trash2 size={20} color={colors.danger} />
                  </Pressable>
                </View>
              ))}
            </>
          )}
        </Card>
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
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: minTouchTarget,
    paddingHorizontal: space.xs,
    borderRadius: radius.md,
    backgroundColor: colors.bg,
  },
  delete: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
});
