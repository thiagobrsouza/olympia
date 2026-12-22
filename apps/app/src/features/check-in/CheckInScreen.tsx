import {
  MEASUREMENT_KEYS,
  checkInInputSchema,
  todayInSaoPaulo,
  type ActivityLevel,
  type Measurements,
} from '@olympia/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import { ApiError, type ApiClient, type CheckIn } from '../../lib/api';
import { colors, space } from '../../theme';
import {
  Button,
  Card,
  ConfirmModal,
  EmptyState,
  ErrorState,
  Loading,
  PageHeader,
  Select,
  Text,
  TextField,
  useToast,
} from '../../ui';
import { FormAlert } from '../auth/AuthLayout';
import { errorMessage, type FieldErrors } from '../auth/form';
import { DateNav } from '../diary/DateNav';
import { toFieldText } from '../profile/format';
import { activityOptions } from '../profile/ProfileFields';
import { useSession } from '../session/session';
import { parseSigned } from '../training/format';

const t = messages.checkIn;
type MeasurementKey = keyof Measurements;
type MeasurementTexts = Record<MeasurementKey, string>;

const measurementTexts = (measurements: Measurements | null): MeasurementTexts =>
  Object.fromEntries(
    MEASUREMENT_KEYS.map((key) => [key, toFieldText(measurements?.[key])]),
  ) as MeasurementTexts;

type Loaded =
  | { status: 'loading' }
  | { status: 'error'; offline: boolean }
  | { status: 'missing' }
  | { status: 'ready'; checkIn: CheckIn | null; activityLevel: ActivityLevel | null };

async function load(client: ApiClient, id: string | undefined): Promise<Loaded> {
  try {
    if (id) return { status: 'ready', checkIn: await client.getCheckIn(id), activityLevel: null };
    const profile = await client.getProfile();
    return { status: 'ready', checkIn: null, activityLevel: profile?.activityLevel ?? null };
  } catch (error) {
    return error instanceof ApiError && [400, 404].includes(error.status)
      ? { status: 'missing' }
      : { status: 'error', offline: error instanceof ApiError && error.isNetwork };
  }
}

/** Check-in (H15, H16): peso, nível de atividade revisável e medidas opcionais. */
export function CheckInScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const { client } = useSession();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  useEffect(() => {
    let active = true;
    void load(client, id).then((next) => active && setLoaded(next));
    return () => {
      active = false;
    };
  }, [client, id, attempt]);

  const retry = () => {
    setLoaded({ status: 'loading' });
    setAttempt((value) => value + 1);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <PageHeader title={id ? t.editTitle : t.newTitle} onBack={back} />
        {loaded.status === 'loading' && <Loading />}
        {loaded.status === 'error' && (
          // Check-in exige internet (H18).
          <ErrorState
            message={loaded.offline ? messages.api.network : t.loadError}
            onRetry={retry}
          />
        )}
        {loaded.status === 'missing' && (
          <EmptyState title={t.notFound} action={{ label: messages.common.back, onPress: back }} />
        )}
        {loaded.status === 'ready' && (
          <CheckInForm
            checkIn={loaded.checkIn}
            activityLevel={loaded.checkIn?.activityLevel ?? loaded.activityLevel}
            onDone={back}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function CheckInForm({
  checkIn,
  activityLevel: initialActivity,
  onDone,
}: {
  checkIn: CheckIn | null;
  activityLevel: ActivityLevel | null;
  onDone: () => void;
}) {
  const { client } = useSession();
  const toast = useToast();
  const [date, setDate] = useState(checkIn?.date ?? todayInSaoPaulo());
  const [weightText, setWeightText] = useState(toFieldText(checkIn?.weightKg));
  const [activityLevel, setActivityLevel] = useState<ActivityLevel | null>(initialActivity);
  const [measurements, setMeasurements] = useState(() =>
    measurementTexts(checkIn?.measurements ?? null),
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function save() {
    setAlert(null);
    const filled = Object.fromEntries(
      MEASUREMENT_KEYS.flatMap((key) => {
        const value = parseSigned(measurements[key]);
        return value === undefined ? [] : [[key, value]];
      }),
    );
    const parsed = checkInInputSchema.safeParse({
      date,
      weightKg: parseSigned(weightText),
      activityLevel: activityLevel ?? undefined,
      measurements: filled,
    });
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        // Medidas aparecem no campo de cada uma (measurements.waistCm → waistCm).
        const field = String(issue.path[issue.path[0] === 'measurements' ? 1 : 0] ?? '');
        next[field] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      if (checkIn) await client.updateCheckIn(checkIn.id, parsed.data);
      else await client.createCheckIn(parsed.data);
      toast.show(t.saved);
      onDone();
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fieldErrors);
      setAlert(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!checkIn) return;
    setDeleting(true);
    try {
      await client.deleteCheckIn(checkIn.id);
      setConfirmDelete(false);
      toast.show(t.deleted);
      onDone();
    } catch (error) {
      setConfirmDelete(false);
      setAlert(errorMessage(error));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Card>
        <Text tone="muted">{t.intro}</Text>
        <View style={styles.field}>
          <Text variant="label">{messages.diary.date}</Text>
          <DateNav date={date} onChange={setDate} />
          {errors.date && <Text tone="danger">{errors.date}</Text>}
        </View>
        <TextField
          label={t.weight}
          value={weightText}
          onChangeText={setWeightText}
          keyboardType="decimal-pad"
          error={errors.weightKg}
          required
        />
        <Select
          label={messages.profile.activityLevel}
          value={activityLevel}
          options={activityOptions}
          onChange={setActivityLevel}
          error={errors.activityLevel}
        />
      </Card>
      <Card title={t.measurements}>
        <Text variant="caption">{t.measurementsHint}</Text>
        {MEASUREMENT_KEYS.map((key) => (
          <TextField
            key={key}
            label={t.fieldLabel(t.metrics[key], t.units[key])}
            value={measurements[key]}
            onChangeText={(text) => setMeasurements((current) => ({ ...current, [key]: text }))}
            keyboardType="decimal-pad"
            error={errors[key]}
          />
        ))}
      </Card>
      {alert && <FormAlert tone="danger" message={alert} />}
      <Button label={t.save} onPress={save} loading={saving} fullWidth />
      {checkIn?.isFirst && <Text variant="caption">{t.firstOnlyEdit}</Text>}
      {checkIn && !checkIn.isFirst && (
        <Button
          label={t.delete}
          icon={Trash2}
          variant="ghost"
          onPress={() => setConfirmDelete(true)}
          fullWidth
        />
      )}
      <ConfirmModal
        visible={confirmDelete}
        title={t.deleteTitle}
        message={t.deleteMessage}
        confirmLabel={t.delete}
        destructive
        loading={deleting}
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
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
  field: { gap: space.xs / 2 },
});
