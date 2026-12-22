import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pencil } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import { ApiError, type ApiClient, type Food } from '../../lib/api';
import { colors, space } from '../../theme';
import { Badge, Button, Card, EmptyState, ErrorState, Loading, PageHeader, Text } from '../../ui';
import { formatNumber } from '../profile/format';
import { useSession } from '../session/session';

const t = messages.foods;
export const FOODS_HREF = '/foods';

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'missing' }
  | { status: 'ready'; food: Food };

function subscribe(client: ApiClient, id: string, apply: (state: State) => void) {
  let active = true;
  client.getFood(id).then(
    (food) => active && apply({ status: 'ready', food }),
    (error) =>
      active &&
      apply({
        status:
          error instanceof ApiError && [400, 404].includes(error.status) ? 'missing' : 'error',
      }),
  );
  return () => {
    active = false;
  };
}

/** Voltar para a lista de alimentos (ou para onde a pessoa veio). */
export function useBackToFoods() {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace(FOODS_HREF));
}

/** Detalhe do alimento (H07): nutrientes por 100 e por porção, com a fonte. */
export function FoodDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client } = useSession();
  const router = useRouter();
  const back = useBackToFoods();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => subscribe(client, id, setState), [client, id, attempt]);

  const retry = () => {
    setState({ status: 'loading' });
    setAttempt((value) => value + 1);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <PageHeader
          title={state.status === 'ready' ? state.food.name : t.detailTitle}
          onBack={back}
        />
        {state.status === 'loading' && <Loading />}
        {state.status === 'error' && <ErrorState message={t.loadError} onRetry={retry} />}
        {state.status === 'missing' && (
          <EmptyState
            title={t.notFoundTitle}
            action={{ label: messages.common.back, onPress: back }}
          />
        )}
        {state.status === 'ready' && (
          <FoodDetail
            food={state.food}
            onEdit={() => router.push(`/foods/custom/${state.food.id}`)}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function FoodDetail({ food, onEdit }: { food: Food; onEdit: () => void }) {
  const per = (value: number) => (value * food.servingSize) / 100;
  const showServing = food.servingSize !== 100;
  const rows: { label: string; value: number | null; unit: string }[] = [
    { label: t.kcal, value: food.kcal100, unit: 'kcal' },
    { label: t.protein, value: food.protein100, unit: 'g' },
    { label: t.carbs, value: food.carbs100, unit: 'g' },
    { label: t.fat, value: food.fat100, unit: 'g' },
    { label: t.fiber, value: food.fiber100, unit: 'g' },
  ];
  const show = (value: number | null, unit: string) =>
    value === null ? t.notInformed : `${formatNumber(round1(value))} ${unit}`;

  return (
    <>
      {food.category && <Badge label={t.categories[food.category]} tone="info" />}
      <Card title={t.nutrients}>
        <View style={styles.headerRow}>
          <Text variant="label" style={styles.cellLabel}>
            {' '}
          </Text>
          <Text variant="label" style={styles.cell}>
            {t.per100(food.unit)}
          </Text>
          {showServing && (
            <Text variant="label" style={styles.cell}>
              {`${formatNumber(food.servingSize)} ${food.unit}`}
            </Text>
          )}
        </View>
        {rows.map((row) => (
          <View
            key={row.label}
            style={styles.row}
            accessible
            accessibilityLabel={`${row.label}: ${show(row.value, row.unit)} ${t.per100(food.unit)}`}
          >
            <Text style={styles.cellLabel}>{row.label}</Text>
            <Text variant="bodyStrong" style={styles.cell}>
              {show(row.value, row.unit)}
            </Text>
            {showServing && (
              <Text style={styles.cell}>
                {show(row.value === null ? null : per(row.value), row.unit)}
              </Text>
            )}
          </View>
        ))}
        <Text variant="caption">{t.serving(formatNumber(food.servingSize), food.unit)}</Text>
      </Card>
      <Card title={t.source}>
        <Text>{food.source === 'taco' ? t.tacoSource(food.sourceCode ?? '') : t.mineSource}</Text>
        {food.source === 'taco' && <Text variant="caption">{t.officialReadOnly}</Text>}
      </Card>
      {food.mine && <Button label={t.edit} icon={Pencil} variant="secondary" onPress={onEdit} />}
    </>
  );
}

const round1 = (value: number) => Math.round(value * 10) / 10;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: {
    padding: space.md,
    gap: space.md,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  headerRow: { flexDirection: 'row', gap: space.sm },
  row: {
    flexDirection: 'row',
    gap: space.sm,
    paddingVertical: space.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  cellLabel: { flex: 1.2 },
  cell: { flex: 1, textAlign: 'right' },
});
