import {
  DEFAULT_MET,
  EXERCISE_TYPES,
  exerciseInputSchema,
  type ExerciseType,
} from '@olympia/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import { ApiError, type ApiClient, type Exercise, type ExerciseHistoryEntry } from '../../lib/api';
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
import { errorMessage, zodFieldErrors, type FieldErrors } from '../auth/form';
import { dateLabel } from '../diary/dates';
import { toFieldText } from '../profile/format';
import { useSession } from '../session/session';
import { NEW_EXERCISE_ID, parseSigned, setText } from './format';

const t = messages.training;

type Loaded =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'missing' }
  | { status: 'ready'; exercise: Exercise | null };

async function load(client: ApiClient, id: string): Promise<Loaded> {
  if (id === NEW_EXERCISE_ID) return { status: 'ready', exercise: null };
  try {
    return { status: 'ready', exercise: await client.getExercise(id) };
  } catch (error) {
    return error instanceof ApiError && [400, 404].includes(error.status)
      ? { status: 'missing' }
      : { status: 'error' };
  }
}

/** Exercício (H13, H14): nome, tipo e MET, e o histórico de cargas. */
export function ExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { client } = useSession();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  const back = () => (router.canGoBack() ? router.back() : router.replace('/exercises'));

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
        <PageHeader title={id === NEW_EXERCISE_ID ? t.newTitle : t.editTitle} onBack={back} />
        {loaded.status === 'loading' && <Loading />}
        {loaded.status === 'error' && <ErrorState message={t.loadError} onRetry={retry} />}
        {loaded.status === 'missing' && (
          <EmptyState title={t.notFound} action={{ label: messages.common.back, onPress: back }} />
        )}
        {loaded.status === 'ready' && (
          <>
            <ExerciseForm
              exercise={loaded.exercise}
              onSaved={(exercise) => {
                if (!loaded.exercise) back();
                else setLoaded({ status: 'ready', exercise });
              }}
              onDeleted={back}
            />
            {loaded.exercise && <History exerciseId={loaded.exercise.id} />}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function ExerciseForm({
  exercise,
  onSaved,
  onDeleted,
}: {
  exercise: Exercise | null;
  onSaved: (exercise: Exercise) => void;
  onDeleted: () => void;
}) {
  const { client } = useSession();
  const toast = useToast();
  const [name, setName] = useState(exercise?.name ?? '');
  const [type, setType] = useState<ExerciseType | null>(exercise?.type ?? null);
  const [metText, setMetText] = useState(toFieldText(exercise?.met));
  // MET segue o padrão do tipo até a pessoa mexer nele.
  const [metEdited, setMetEdited] = useState(exercise !== null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const chooseType = (next: ExerciseType) => {
    setType(next);
    if (!metEdited) setMetText(toFieldText(DEFAULT_MET[next]));
  };

  async function save() {
    setAlert(null);
    const parsed = exerciseInputSchema.safeParse({ name, type, met: parseSigned(metText) });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const result = exercise
        ? await client.updateExercise(exercise.id, parsed.data)
        : await client.createExercise(parsed.data);
      toast.show(t.saved);
      onSaved(result);
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fieldErrors);
      setAlert(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!exercise) return;
    setDeleting(true);
    try {
      await client.deleteExercise(exercise.id);
      setConfirmDelete(false);
      toast.show(t.deleted);
      onDeleted();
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
        <TextField
          label={t.name}
          value={name}
          onChangeText={setName}
          placeholder={t.namePlaceholder}
          error={errors.name}
          required
        />
        <Select
          label={t.type}
          value={type}
          options={EXERCISE_TYPES.map((value) => ({ value, label: t.types[value] }))}
          onChange={chooseType}
          error={errors.type}
        />
        <TextField
          label={t.met}
          value={metText}
          onChangeText={(text) => {
            setMetEdited(true);
            setMetText(text);
          }}
          keyboardType="decimal-pad"
          helper={t.metHint}
          error={errors.met}
          required
        />
      </Card>
      {alert && <FormAlert tone="danger" message={alert} />}
      <Button label={t.save} onPress={save} loading={saving} fullWidth />
      {exercise && (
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

type HistoryState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; entries: ExerciseHistoryEntry[] };

/** Evolução de carga (H14): séries por data, do treino mais recente. */
function History({ exerciseId }: { exerciseId: string }) {
  const { client } = useSession();
  const [state, setState] = useState<HistoryState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    client.exerciseHistory(exerciseId).then(
      (entries) => active && setState({ status: 'ready', entries }),
      () => active && setState({ status: 'error' }),
    );
    return () => {
      active = false;
    };
  }, [client, exerciseId, attempt]);

  return (
    <Card title={t.history}>
      {state.status === 'loading' && <Loading />}
      {state.status === 'error' && (
        <ErrorState
          message={t.historyError}
          onRetry={() => {
            setState({ status: 'loading' });
            setAttempt((value) => value + 1);
          }}
        />
      )}
      {state.status === 'ready' && state.entries.length === 0 && (
        <Text tone="muted">{t.noHistory}</Text>
      )}
      {state.status === 'ready' &&
        state.entries.map((entry) => {
          const sets = entry.sets.map(setText).join(' · ');
          return (
            <View
              key={entry.workoutId}
              style={styles.entry}
              accessible
              accessibilityLabel={`${dateLabel(entry.date)}: ${sets}`}
            >
              <Text variant="bodyStrong">{dateLabel(entry.date)}</Text>
              <Text variant="caption">{sets}</Text>
            </View>
          );
        })}
    </Card>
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
  entry: {
    gap: space.xs / 2,
    paddingVertical: space.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
