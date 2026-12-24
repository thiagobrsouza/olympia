import { FOOD_CATEGORIES, type FoodCategory } from '@olympia/shared';
import { useRouter } from 'expo-router';
import { Plus, SearchX } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import type { ApiClient, Food, FoodPage, FoodSearch } from '../../lib/api';
import { colors, minTouchTarget, radius, space } from '../../theme';
import { Badge, Button, DataList, PageHeader, Pagination, Text, TextField } from '../../ui';
import { formatNumber } from '../profile/format';
import { MealTemplatesList, NEW_MEAL_TEMPLATE_ID } from '../meal-templates/MealTemplatesList';
import { useSession } from '../session/session';

const t = messages.foods;
export const FOODS_PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 300;

type Tab = 'official' | 'mine' | 'meals';
type ListState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; page: FoodPage };

/** Busca na API e aplica o resultado só se a tela ainda quiser (evita corrida). */
function subscribe(client: ApiClient, search: FoodSearch, apply: (state: ListState) => void) {
  let active = true;
  client.searchFoods(search).then(
    (page) => active && apply({ status: 'ready', page }),
    () => active && apply({ status: 'error' }),
  );
  return () => {
    active = false;
  };
}

/** Alimentos (H07, H08): busca, oficiais por categoria e meus alimentos. */
export function FoodsScreen() {
  const router = useRouter();
  const { client } = useSession();
  const [tab, setTab] = useState<Tab>('official');
  const [category, setCategory] = useState<FoodCategory | null>(null);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<ListState>({ status: 'loading' });

  // Busca depois que a pessoa para de digitar.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(text.trim());
      setPage(1);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    if (tab === 'meals') return undefined;
    // Nas oficiais, a busca inclui também os meus (marcados como "Meu", H08).
    const search: FoodSearch =
      tab === 'mine'
        ? { scope: 'mine', q: query, page, pageSize: FOODS_PAGE_SIZE }
        : {
            scope: query ? 'all' : 'official',
            q: query,
            category: category ?? undefined,
            page,
            pageSize: FOODS_PAGE_SIZE,
          };
    return subscribe(client, search, setState);
  }, [client, tab, category, query, page, attempt]);

  const changeTab = (next: Tab) => {
    setState({ status: 'loading' });
    setTab(next);
    setPage(1);
  };
  const changeCategory = (next: FoodCategory | null) => {
    setState({ status: 'loading' });
    setCategory(next);
    setPage(1);
  };
  const retry = () => {
    setState({ status: 'loading' });
    setAttempt((value) => value + 1);
  };
  const createMine = () => router.push('/foods/custom/new');

  const data = state.status === 'ready' ? state.page : null;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const empty =
    query.length > 0
      ? {
          title: t.notFoundTitle,
          description: t.notFoundDescription,
          icon: SearchX,
          action: { label: t.createMine, onPress: createMine },
        }
      : tab === 'mine'
        ? {
            title: t.noMineTitle,
            description: t.noMineDescription,
            action: { label: t.createMine, onPress: createMine },
          }
        : { title: messages.ui.emptyTitle };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <PageHeader title={messages.nav.foods} />
        {/* Como em Exercícios: título em cima, botões grandes de cadastro embaixo. */}
        <View style={styles.actions}>
          <Button label={t.createMine} icon={Plus} onPress={createMine} />
          <Button
            label={messages.mealTemplates.create}
            icon={Plus}
            variant="secondary"
            onPress={() => router.push(`/foods/meals/${NEW_MEAL_TEMPLATE_ID}`)}
          />
        </View>
        {tab !== 'meals' && (
          <TextField
            label={t.searchLabel}
            value={text}
            onChangeText={setText}
            placeholder={t.searchPlaceholder}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
        )}
        <View style={styles.row} accessibilityRole="tablist">
          {(['official', 'mine', 'meals'] as const).map((value) => (
            <Chip
              key={value}
              role="tab"
              label={t.tabs[value]}
              selected={tab === value}
              onPress={() => changeTab(value)}
            />
          ))}
        </View>
        {tab === 'official' && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.row}>
              {[null, ...FOOD_CATEGORIES].map((value) => (
                <Chip
                  key={value ?? 'all'}
                  role="radio"
                  label={value ? t.categories[value] : t.allCategories}
                  selected={category === value}
                  onPress={() => changeCategory(value)}
                />
              ))}
            </View>
          </ScrollView>
        )}
        {tab === 'meals' && <MealTemplatesList />}
        {tab !== 'meals' && (
          <DataList
            data={data?.items}
            loading={state.status === 'loading'}
            error={state.status === 'error' ? t.loadError : null}
            onRetry={retry}
            keyExtractor={(food) => food.id}
            empty={empty}
            renderItem={(food) => (
              <FoodRow food={food} onPress={() => router.push(`/foods/${food.id}`)} />
            )}
          />
        )}
        {tab !== 'meals' && data && data.total > data.pageSize && (
          <Pagination page={page} totalPages={totalPages} onChange={setPage} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function FoodRow({ food, onPress }: { food: Food; onPress: () => void }) {
  const kcal = t.kcalPer100(formatNumber(Math.round(food.kcal100)), food.unit);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${food.name}${food.mine ? ` (${t.mineBadge})` : ''}, ${kcal}`}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <View style={styles.itemText}>
        <Text variant="bodyStrong">{food.name}</Text>
        <Text variant="caption">{kcal}</Text>
      </View>
      {food.mine && <Badge label={t.mineBadge} tone="primary" />}
    </Pressable>
  );
}

function Chip({
  label,
  selected,
  onPress,
  role,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  role: 'tab' | 'radio';
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={label}
      aria-selected={selected}
      aria-checked={role === 'radio' ? selected : undefined}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text variant="label" tone={selected ? 'primary' : 'default'}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  safe: { flex: 1, backgroundColor: colors.bg },
  container: {
    padding: space.md,
    gap: space.md,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  row: { flexDirection: 'row', gap: space.xs, flexWrap: 'wrap' },
  chip: {
    minHeight: minTouchTarget,
    justifyContent: 'center',
    paddingHorizontal: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: { borderColor: colors.primaryStrong, backgroundColor: colors.primarySoft },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: minTouchTarget + 16,
    padding: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.8 },
  itemText: { flex: 1, gap: space.xs / 2 },
});
