import { useFocusEffect, useRouter } from 'expo-router';
import { Dumbbell, Plus } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import type { ApiClient, Exercise, ExerciseSuggestion, Workout } from '../../lib/api';
import { colors, minTouchTarget, radius, space } from '../../theme';
import { Button, Card, Checkbox, ErrorState, Loading, PageHeader, Text, useToast } from '../../ui';
import { FormAlert } from '../auth/AuthLayout';
import { errorMessage } from '../auth/form';
import { dateLabel } from '../diary/dates';
import { formatNumber } from '../profile/format';
import { useSession } from '../session/session';
import { NEW_EXERCISE_ID } from './format';

const t = messages.training;

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; exercises: Exercise[]; workouts: Workout[] };

function subscribe(client: ApiClient, apply: (state: State) => void) {
  let active = true;
  Promise.all([client.listExercises(), client.listWorkouts()]).then(
    ([exercises, workouts]) => active && apply({ status: 'ready', exercises, workouts }),
    () => active && apply({ status: 'error' }),
  );
  return () => {
    active = false;
  };
}

/** Exercícios (H13, H14): meus exercícios, sugestões na lista vazia e treinos recentes. */
export function ExercisesScreen() {
  const router = useRouter();
  const { client } = useSession();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  // Cada tentativa gera um pedido novo.
  const request = useMemo(() => ({ client, attempt }), [client, attempt]);

  // Recarrega ao voltar de um exercício ou de um treino.
  useFocusEffect(useCallback(() => subscribe(request.client, setState), [request]));

  const reload = () => {
    setState({ status: 'loading' });
    setAttempt((value) => value + 1);
  };
  const openExercise = (id: string) => router.push(`/exercises/${id}`);
  const openWorkout = (workout?: Workout) =>
    router.push({
      pathname: '/log/workout',
      params: workout ? { id: workout.id, date: workout.date } : {},
    });

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <PageHeader title={messages.nav.exercises} />
        {state.status === 'loading' && <Loading />}
        {state.status === 'error' && <ErrorState message={t.loadError} onRetry={reload} />}
        {state.status === 'ready' && (
          <>
            {state.exercises.length > 0 && (
              <View style={styles.actions}>
                <Button label={t.logWorkout} icon={Dumbbell} onPress={() => openWorkout()} />
                <Button
                  label={t.newExercise}
                  icon={Plus}
                  variant="secondary"
                  onPress={() => openExercise(NEW_EXERCISE_ID)}
                />
              </View>
            )}
            {state.exercises.length === 0 ? (
              <Suggestions onAdded={reload} onCreate={() => openExercise(NEW_EXERCISE_ID)} />
            ) : (
              <Card title={t.myExercises}>
                {state.exercises.map((exercise) => {
                  const summary = t.exerciseSummary(
                    t.types[exercise.type],
                    formatNumber(exercise.met),
                  );
                  return (
                    <Pressable
                      key={exercise.id}
                      onPress={() => openExercise(exercise.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`${exercise.name}, ${summary}`}
                      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
                    >
                      <View style={styles.flex}>
                        <Text variant="bodyStrong">{exercise.name}</Text>
                        <Text variant="caption">{summary}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </Card>
            )}
            <Card title={t.recentWorkouts}>
              <Text variant="caption">{t.recentHint}</Text>
              {state.workouts.length === 0 && <Text tone="muted">{t.noWorkouts}</Text>}
              {state.workouts.map((workout) => {
                const names = workout.exercises.map((exercise) => exercise.name).join(', ');
                const summary = t.workoutSummary(
                  dateLabel(workout.date),
                  formatNumber(workout.durationMin),
                  formatNumber(Math.round(workout.kcalBurned)),
                );
                return (
                  <Pressable
                    key={workout.id}
                    onPress={() => openWorkout(workout)}
                    accessibilityRole="button"
                    accessibilityLabel={`${names}, ${summary}`}
                    style={({ pressed }) => [styles.item, pressed && styles.pressed]}
                  >
                    <View style={styles.flex}>
                      <Text variant="bodyStrong" numberOfLines={2}>
                        {names}
                      </Text>
                      <Text variant="caption">{summary}</Text>
                    </View>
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

type SuggestionsState =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; items: ExerciseSuggestion[] };

/** Lista vazia (H13): orientação e sugestões do Compendium para adicionar de uma vez. */
function Suggestions({ onAdded, onCreate }: { onAdded: () => void; onCreate: () => void }) {
  const { client } = useSession();
  const toast = useToast();
  const [state, setState] = useState<SuggestionsState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const request = useMemo(() => ({ client, attempt }), [client, attempt]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      request.client.exerciseSuggestions().then(
        (items) => active && setState({ status: 'ready', items }),
        () => active && setState({ status: 'error' }),
      );
      return () => {
        active = false;
      };
    }, [request]),
  );

  const toggle = (name: string, checked: boolean) =>
    setChosen((current) => {
      const next = new Set(current);
      if (checked) next.add(name);
      else next.delete(name);
      return next;
    });

  async function add(items: ExerciseSuggestion[]) {
    const selected = items.filter((item) => chosen.has(item.name));
    if (selected.length === 0) {
      setAlert(t.chooseSuggestions);
      return;
    }
    setAlert(null);
    setBusy(true);
    try {
      for (const item of selected) {
        await client.createExercise({ name: item.name, type: item.type, met: item.met });
      }
      toast.show(t.suggestionsAdded);
      onAdded();
    } catch (error) {
      setAlert(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card title={t.emptyTitle}>
        <Text tone="muted">{t.emptyDescription}</Text>
        <Button label={t.newExercise} icon={Plus} variant="secondary" onPress={onCreate} />
      </Card>
      <Card title={t.suggestionsTitle}>
        <Text variant="caption">{t.suggestionsHint}</Text>
        {state.status === 'loading' && <Loading />}
        {state.status === 'error' && (
          <ErrorState
            message={t.loadError}
            onRetry={() => {
              setState({ status: 'loading' });
              setAttempt((value) => value + 1);
            }}
          />
        )}
        {state.status === 'ready' && (
          <>
            {state.items.map((item) => (
              <Checkbox
                key={item.name}
                label={t.suggestionLabel(item.name, t.types[item.type], formatNumber(item.met))}
                checked={chosen.has(item.name)}
                onChange={(checked) => toggle(item.name, checked)}
              />
            ))}
            {alert && <FormAlert tone="danger" message={alert} />}
            <Button
              label={t.addSuggestions(chosen.size)}
              onPress={() => add(state.items)}
              loading={busy}
              fullWidth
            />
          </>
        )}
      </Card>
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
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: minTouchTarget,
    paddingVertical: space.xs,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.8 },
  flex: { flex: 1 },
});
