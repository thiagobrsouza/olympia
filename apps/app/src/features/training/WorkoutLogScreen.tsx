import {
  calculateWorkoutKcal,
  workoutInputSchema,
  workoutSetSchema,
  type ExerciseType,
} from '@olympia/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Plus, Trash2, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import { ApiError, type ApiClient, type Exercise, type Workout } from '../../lib/api';
import { newId } from '../../lib/ids';
import { colors, minTouchTarget, space } from '../../theme';
import {
  Badge,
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
import { DateNav } from '../diary/DateNav';
import { diaryDateParam } from '../diary/dates';
import { formatNumber, toFieldText } from '../profile/format';
import { useSession } from '../session/session';
import { parseSigned } from './format';

const t = messages.training;

interface SetDraft {
  key: string;
  a: string; // repetições ou duração (min)
  b: string; // carga (kg) ou distância (km)
}

interface ExerciseDraft {
  key: string;
  /** null: o exercício original foi excluído. */
  exerciseId: string | null;
  name: string;
  type: ExerciseType;
  met: number;
  sets: SetDraft[];
}

const isCardio = (type: ExerciseType) => type === 'cardio';
const emptySet = (): SetDraft => ({ key: newId(), a: '', b: '' });

const draftsOf = (workout: Workout): ExerciseDraft[] =>
  workout.exercises.map((exercise) => ({
    key: newId(),
    exerciseId: exercise.exerciseId,
    name: exercise.name,
    type: exercise.type,
    met: exercise.met,
    sets: exercise.sets.map((set) => {
      const cardio = isCardio(exercise.type);
      const a = cardio ? set.durationMin : set.reps;
      const b = cardio ? set.distanceKm : set.loadKg;
      return {
        key: newId(),
        a: toFieldText(a ?? undefined),
        b: toFieldText(b ?? undefined),
      };
    }),
  }));

type Loaded =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'missing' }
  | {
      status: 'ready';
      exercises: Exercise[];
      weightKg: number | null;
      workout: Workout | null;
    };

async function load(client: ApiClient, id: string | undefined): Promise<Loaded> {
  try {
    const [exercises, profile, workout] = await Promise.all([
      client.listExercises(),
      client.getProfile(),
      id ? client.getWorkout(id) : Promise.resolve(null),
    ]);
    return { status: 'ready', exercises, weightKg: profile?.weightKg ?? null, workout };
  } catch (error) {
    return error instanceof ApiError && [400, 404].includes(error.status)
      ? { status: 'missing' }
      : { status: 'error' };
  }
}

/** Registrar treino (H14): data, duração, exercícios com séries e gasto estimado. */
export function WorkoutLogScreen() {
  const params = useLocalSearchParams<{ id?: string; date?: string }>();
  const router = useRouter();
  const { client } = useSession();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  useEffect(() => {
    let active = true;
    void load(client, params.id).then((next) => active && setLoaded(next));
    return () => {
      active = false;
    };
  }, [client, params.id, attempt]);

  const retry = () => {
    setLoaded({ status: 'loading' });
    setAttempt((value) => value + 1);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <PageHeader title={params.id ? t.editWorkoutTitle : t.logTitle} onBack={back} />
        {loaded.status === 'loading' && <Loading />}
        {loaded.status === 'error' && <ErrorState message={t.loadError} onRetry={retry} />}
        {loaded.status === 'missing' && (
          <EmptyState
            title={t.workoutNotFound}
            action={{ label: messages.common.back, onPress: back }}
          />
        )}
        {loaded.status === 'ready' && (
          <WorkoutForm
            exercises={loaded.exercises}
            weightKg={loaded.weightKg}
            workout={loaded.workout}
            initialDate={loaded.workout?.date ?? diaryDateParam(params.date)}
            onDone={back}
            onCreateExercise={() => router.push('/exercises/new')}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function WorkoutForm({
  exercises,
  weightKg,
  workout,
  initialDate,
  onDone,
  onCreateExercise,
}: {
  exercises: Exercise[];
  weightKg: number | null;
  workout: Workout | null;
  initialDate: string;
  onDone: () => void;
  onCreateExercise: () => void;
}) {
  const { client } = useSession();
  const toast = useToast();
  // ID gerado uma vez: tentar salvar de novo não duplica o treino.
  const [id] = useState(() => workout?.id ?? newId());
  const [date, setDate] = useState(initialDate);
  const [durationText, setDurationText] = useState(toFieldText(workout?.durationMin));
  const [items, setItems] = useState<ExerciseDraft[]>(workout ? draftsOf(workout) : []);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [setErrorsByKey, setSetErrorsByKey] = useState<Record<string, string>>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const hasRemoved = items.some((item) => item.exerciseId === null);
  const duration = parseSigned(durationText);
  const estimate =
    weightKg && duration && duration > 0 && items.length > 0
      ? calculateWorkoutKcal({ weightKg, durationMin: duration, mets: items.map((i) => i.met) })
      : null;

  const estimateText =
    estimate !== null
      ? `${formatNumber(estimate)} kcal`
      : weightKg
        ? t.estimatePending
        : t.estimateNoWeight;

  const addExercise = (exerciseId: string) => {
    const exercise = exercises.find((item) => item.id === exerciseId)!;
    setItems((current) => [
      ...current,
      {
        key: newId(),
        exerciseId: exercise.id,
        name: exercise.name,
        type: exercise.type,
        met: exercise.met,
        sets: [emptySet()],
      },
    ]);
  };
  const changeItem = (key: string, change: (item: ExerciseDraft) => ExerciseDraft) =>
    setItems((current) => current.map((item) => (item.key === key ? change(item) : item)));
  const removeItem = (key: string) =>
    setItems((current) => current.filter((item) => item.key !== key));
  const changeSet = (itemKey: string, setKey: string, field: 'a' | 'b', text: string) =>
    changeItem(itemKey, (item) => ({
      ...item,
      sets: item.sets.map((set) => (set.key === setKey ? { ...set, [field]: text } : set)),
    }));
  // Série nova repete os valores da anterior: é o caso mais comum.
  const addSet = (itemKey: string) =>
    changeItem(itemKey, (item) => {
      const last = item.sets[item.sets.length - 1];
      return {
        ...item,
        sets: [...item.sets, last ? { ...last, key: newId() } : emptySet()],
      };
    });
  const removeSet = (itemKey: string, setKey: string) =>
    changeItem(itemKey, (item) => ({
      ...item,
      sets: item.sets.filter((set) => set.key !== setKey),
    }));

  async function save() {
    setAlert(null);
    if (hasRemoved) {
      setAlert(t.removedExerciseHint);
      return;
    }
    const nextSetErrors: Record<string, string> = {};
    const parsedExercises = items.map((item) => ({
      exerciseId: item.exerciseId!,
      sets: item.sets.flatMap((set) => {
        const a = parseSigned(set.a);
        const b = parseSigned(set.b);
        if (a === undefined && b === undefined) return [];
        const raw = isCardio(item.type)
          ? { durationMin: a, distanceKm: b }
          : { reps: a, loadKg: b };
        const result = workoutSetSchema.safeParse(raw);
        if (!result.success) {
          nextSetErrors[set.key] = result.error.issues[0]!.message;
          return [];
        }
        return [result.data];
      }),
    }));
    const parsed = workoutInputSchema.safeParse({
      date,
      durationMin: duration,
      exercises: parsedExercises,
    });
    setSetErrorsByKey(nextSetErrors);
    if (!parsed.success || Object.keys(nextSetErrors).length > 0) {
      setErrors(parsed.success ? {} : zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const result = await client.putWorkout(id, parsed.data);
      toast.show(result === 'queued' ? messages.offline.queued : t.workoutSaved);
      onDone();
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fieldErrors);
      setAlert(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setDeleting(true);
    try {
      await client.deleteWorkout(id);
      setConfirmDelete(false);
      toast.show(t.workoutDeleted);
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
        <View style={styles.field}>
          <Text variant="label">{messages.diary.date}</Text>
          <DateNav date={date} onChange={setDate} />
          {errors.date && <Text tone="danger">{errors.date}</Text>}
        </View>
        <TextField
          label={t.duration}
          value={durationText}
          onChangeText={setDurationText}
          keyboardType="number-pad"
          error={errors.durationMin}
          required
        />
      </Card>
      <Card title={t.exercises}>
        {items.length === 0 && (
          <Text tone={errors.exercises ? 'danger' : 'muted'}>
            {errors.exercises ?? t.noExercisesInWorkout}
          </Text>
        )}
        {items.map((item) => (
          <ExerciseBlock
            key={item.key}
            item={item}
            setErrors={setErrorsByKey}
            onRemove={() => removeItem(item.key)}
            onChangeSet={(setKey, field, text) => changeSet(item.key, setKey, field, text)}
            onAddSet={() => addSet(item.key)}
            onRemoveSet={(setKey) => removeSet(item.key, setKey)}
          />
        ))}
        {exercises.length === 0 ? (
          <>
            <Text tone="muted">{t.noExercisesYet}</Text>
            <Button
              label={t.newExercise}
              icon={Plus}
              variant="secondary"
              onPress={onCreateExercise}
            />
          </>
        ) : (
          <Select
            label={t.addExercise}
            value={null}
            placeholder={t.chooseExercise}
            options={exercises.map((exercise) => ({
              value: exercise.id,
              label: exercise.name,
              description: t.exerciseSummary(t.types[exercise.type], formatNumber(exercise.met)),
            }))}
            onChange={addExercise}
          />
        )}
      </Card>
      <Card title={t.estimate}>
        <Text variant="bodyStrong" accessibilityLabel={`${t.estimate}: ${estimateText}`}>
          {estimateText}
        </Text>
        <Text variant="caption">{t.estimateHint}</Text>
      </Card>
      {alert && <FormAlert tone="danger" message={alert} />}
      <Button label={t.saveWorkout} onPress={save} loading={saving} fullWidth />
      {workout && (
        <Button
          label={t.deleteWorkout}
          icon={Trash2}
          variant="ghost"
          onPress={() => setConfirmDelete(true)}
          fullWidth
        />
      )}
      <ConfirmModal
        visible={confirmDelete}
        title={t.deleteWorkoutTitle}
        message={t.deleteWorkoutMessage}
        confirmLabel={t.deleteWorkout}
        destructive
        loading={deleting}
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}

function ExerciseBlock({
  item,
  setErrors,
  onRemove,
  onChangeSet,
  onAddSet,
  onRemoveSet,
}: {
  item: ExerciseDraft;
  setErrors: Record<string, string>;
  onRemove: () => void;
  onChangeSet: (setKey: string, field: 'a' | 'b', text: string) => void;
  onAddSet: () => void;
  onRemoveSet: (setKey: string) => void;
}) {
  const cardio = isCardio(item.type);
  const labelA = cardio ? t.setDuration : t.reps;
  const labelB = cardio ? t.distance : t.load;
  return (
    <View style={styles.exercise}>
      <View style={styles.row}>
        <Text variant="bodyStrong" style={styles.flex}>
          {item.name}
        </Text>
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={t.removeExercise(item.name)}
          style={styles.iconButton}
        >
          <X size={20} color={colors.textMuted} />
        </Pressable>
      </View>
      {item.exerciseId === null && <Badge label={t.removedExercise} tone="warning" />}
      {item.sets.map((set, index) => {
        const n = index + 1;
        return (
          <View key={set.key} style={styles.set}>
            <View style={styles.row}>
              <Text variant="label" style={styles.flex}>
                {t.setNumber(n)}
              </Text>
              <Pressable
                onPress={() => onRemoveSet(set.key)}
                accessibilityRole="button"
                accessibilityLabel={t.removeSet(item.name, n)}
                style={styles.iconButton}
              >
                <X size={18} color={colors.textMuted} />
              </Pressable>
            </View>
            <View style={styles.row}>
              <View style={styles.flex}>
                <TextField
                  label={labelA}
                  accessibilityLabel={`${item.name}, ${t.setNumber(n)}: ${labelA}`}
                  value={set.a}
                  onChangeText={(text) => onChangeSet(set.key, 'a', text)}
                  keyboardType={cardio ? 'decimal-pad' : 'number-pad'}
                />
              </View>
              <View style={styles.flex}>
                <TextField
                  label={labelB}
                  accessibilityLabel={`${item.name}, ${t.setNumber(n)}: ${labelB}`}
                  value={set.b}
                  onChangeText={(text) => onChangeSet(set.key, 'b', text)}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>
            {setErrors[set.key] && <Text tone="danger">{setErrors[set.key]}</Text>}
          </View>
        );
      })}
      <Button label={t.addSet} icon={Plus} variant="ghost" onPress={onAddSet} />
    </View>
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
  exercise: {
    gap: space.xs,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  set: { gap: space.xs / 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  iconButton: {
    minWidth: minTouchTarget,
    minHeight: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
