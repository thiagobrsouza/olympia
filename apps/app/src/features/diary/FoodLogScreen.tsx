import { foodLogInputSchema, MEALS, nutrientsFor, type FoodUnit, type Meal } from '@olympia/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Plus, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import { ApiError, type ApiClient, type Food, type FoodLog } from '../../lib/api';
import { newId } from '../../lib/ids';
import { colors, minTouchTarget, radius, space } from '../../theme';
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
import { formatNumber, parseDecimal, toFieldText } from '../profile/format';
import { useSession } from '../session/session';
import { SavedMealsPicker } from '../meal-templates/SavedMealsPicker';
import { DateNav } from './DateNav';
import { diaryDateParam } from './dates';

const t = messages.diary;
const SEARCH_DELAY_MS = 300;

/** O que dá para registrar: um alimento (oficial ou meu) ou a cópia de um registro antigo. */
export interface FoodBasis {
  foodId: string | null;
  name: string;
  unit: FoodUnit;
  /** Porção de referência; nula quando o alimento original foi excluído. */
  servingSize: number | null;
  per100: {
    kcal100: number;
    protein100: number;
    carbs100: number;
    fat100: number;
    fiber100: number | null;
  };
}

export const basisFromFood = (food: Food): FoodBasis => ({
  foodId: food.id,
  name: food.name,
  unit: food.unit,
  servingSize: food.servingSize,
  per100: {
    kcal100: food.kcal100,
    protein100: food.protein100,
    carbs100: food.carbs100,
    fat100: food.fat100,
    fiber100: food.fiber100,
  },
});

/** Valores por 100 tirados do próprio registro (funciona mesmo se o alimento sumiu). */
export function basisFromLog(log: FoodLog, food: Food | null): FoodBasis {
  const per100 = (value: number) => (value / log.quantity) * 100;
  return {
    foodId: log.foodId,
    name: log.foodName,
    unit: log.unit,
    servingSize: food?.servingSize ?? null,
    per100: {
      kcal100: per100(log.kcal),
      protein100: per100(log.proteinG),
      carbs100: per100(log.carbsG),
      fat100: per100(log.fatG),
      fiber100: log.fiberG === null ? null : per100(log.fiberG),
    },
  };
}

type Loaded =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'missing' }
  | { status: 'pick' }
  | { status: 'ready'; basis: FoodBasis; log: FoodLog | null };

/** Carrega o registro a editar ou o alimento escolhido antes. */
async function load(
  client: ApiClient,
  { id, foodId, date }: { id?: string; foodId?: string; date: string },
): Promise<Loaded> {
  try {
    if (id) {
      const log = (await client.getFoodLogs(date)).find((item) => item.id === id);
      if (!log) return { status: 'missing' };
      const food = log.foodId ? await client.getFood(log.foodId).catch(() => null) : null;
      return { status: 'ready', basis: basisFromLog(log, food), log };
    }
    if (foodId)
      return { status: 'ready', basis: basisFromFood(await client.getFood(foodId)), log: null };
    return { status: 'pick' };
  } catch (error) {
    return error instanceof ApiError && [400, 404].includes(error.status)
      ? { status: 'missing' }
      : { status: 'error' };
  }
}

/** Registrar alimento (H09): escolher, informar quantidade, refeição e data. */
export function FoodLogScreen() {
  const params = useLocalSearchParams<{
    id?: string;
    date?: string;
    meal?: string;
    foodId?: string;
  }>();
  const router = useRouter();
  const { client } = useSession();
  const date = diaryDateParam(params.date);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  useEffect(() => {
    let active = true;
    void load(client, { id: params.id, foodId: params.foodId, date }).then(
      (next) => active && setLoaded(next),
    );
    return () => {
      active = false;
    };
  }, [client, params.id, params.foodId, date, attempt]);

  const retry = () => {
    setLoaded({ status: 'loading' });
    setAttempt((value) => value + 1);
  };
  const initialMeal = MEALS.find((meal) => meal === params.meal) ?? null;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <PageHeader title={params.id ? t.editFoodTitle : t.logFoodTitle} onBack={back} />
        {loaded.status === 'loading' && <Loading />}
        {loaded.status === 'error' && <ErrorState onRetry={retry} />}
        {loaded.status === 'missing' && (
          <EmptyState
            title={t.logNotFound}
            action={{ label: messages.common.back, onPress: back }}
          />
        )}
        {loaded.status === 'pick' && (
          <>
            <FoodPicker
              onPick={(food) =>
                setLoaded({ status: 'ready', basis: basisFromFood(food), log: null })
              }
            />
            {/* H10: o lanche de sempre direto do Início, sem ir até Alimentos. */}
            <SavedMealsPicker
              onPick={(template) =>
                router.replace({
                  pathname: '/log/meal',
                  params: { id: template.id, date, ...(initialMeal ? { meal: initialMeal } : {}) },
                })
              }
            />
          </>
        )}
        {loaded.status === 'ready' && (
          <FoodLogForm
            basis={loaded.basis}
            log={loaded.log}
            initialDate={date}
            initialMeal={initialMeal}
            canChange={!params.id}
            onChange={() => setLoaded({ status: 'pick' })}
            onDone={back}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Busca do alimento entre os oficiais e os meus. */
export function FoodPicker({ onPick }: { onPick: (food: Food) => void }) {
  const { client } = useSession();
  const router = useRouter();
  const [text, setText] = useState('');
  const [state, setState] = useState<
    | { status: 'idle' }
    | { status: 'loading' }
    | { status: 'error' }
    | { status: 'ready'; items: Food[] }
  >({ status: 'idle' });

  useEffect(() => {
    const q = text.trim();
    if (!q) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      setState({ status: 'loading' });
      client.searchFoods({ scope: 'all', q, pageSize: 20 }).then(
        (page) => active && setState({ status: 'ready', items: page.items }),
        () => active && setState({ status: 'error' }),
      );
    }, SEARCH_DELAY_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [client, text]);

  const query = text.trim();
  return (
    <>
      <TextField
        label={messages.foods.searchLabel}
        value={text}
        onChangeText={setText}
        placeholder={messages.foods.searchPlaceholder}
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
      />
      {!query && <Text tone="muted">{t.searchHint}</Text>}
      {query !== '' && state.status === 'loading' && <Loading />}
      {query !== '' && state.status === 'error' && (
        <ErrorState message={messages.foods.loadError} />
      )}
      {query !== '' && state.status === 'ready' && state.items.length === 0 && (
        <EmptyState
          title={messages.foods.notFoundTitle}
          description={messages.foods.notFoundDescription}
          action={{
            label: messages.foods.createMine,
            onPress: () => router.push('/foods/custom/new'),
          }}
        />
      )}
      {query !== '' &&
        state.status === 'ready' &&
        state.items.map((food) => {
          const kcal = messages.foods.kcalPer100(formatNumber(Math.round(food.kcal100)), food.unit);
          return (
            <Pressable
              key={food.id}
              onPress={() => onPick(food)}
              accessibilityRole="button"
              accessibilityLabel={`${food.name}${food.mine ? ` (${messages.foods.mineBadge})` : ''}, ${kcal}`}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}
            >
              <View style={styles.flex}>
                <Text variant="bodyStrong">{food.name}</Text>
                <Text variant="caption">{kcal}</Text>
              </View>
              <Plus size={20} color={colors.primaryStrong} />
            </Pressable>
          );
        })}
    </>
  );
}

function FoodLogForm({
  basis,
  log,
  initialDate,
  initialMeal,
  canChange,
  onChange,
  onDone,
}: {
  basis: FoodBasis;
  log: FoodLog | null;
  initialDate: string;
  initialMeal: Meal | null;
  canChange: boolean;
  onChange: () => void;
  onDone: () => void;
}) {
  const { client } = useSession();
  const toast = useToast();
  // ID gerado uma vez: tentar de novo não duplica o registro.
  const [id] = useState(() => log?.id ?? newId());
  const [date, setDate] = useState(log?.date ?? initialDate);
  const [meal, setMeal] = useState<Meal | null>(log?.meal ?? initialMeal);
  const [portions, setPortions] = useState(false);
  const [quantityText, setQuantityText] = useState(
    toFieldText(log?.quantity ?? basis.servingSize ?? 100),
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const typed = parseDecimal(quantityText);
  const quantity =
    typed === undefined || Number.isNaN(typed)
      ? typed
      : Math.round((portions && basis.servingSize ? typed * basis.servingSize : typed) * 100) / 100;
  const preview =
    quantity !== undefined && !Number.isNaN(quantity) && quantity > 0
      ? nutrientsFor(basis.per100, quantity)
      : null;

  function togglePortions(next: boolean) {
    if (next === portions || !basis.servingSize) return;
    // Converte o que já foi digitado para a nova unidade.
    if (typed !== undefined && !Number.isNaN(typed)) {
      const converted = next ? typed / basis.servingSize : typed * basis.servingSize;
      setQuantityText(toFieldText(Math.round(converted * 100) / 100));
    }
    setPortions(next);
  }

  async function save() {
    setAlert(null);
    const parsed = foodLogInputSchema.safeParse({
      date,
      meal: meal ?? undefined,
      foodId: basis.foodId,
      quantity,
    });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const result = await client.putFoodLog(id, parsed.data);
      toast.show(result === 'queued' ? messages.offline.queued : t.saved);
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
      await client.deleteFoodLog(id);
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

  const unitLabel = portions ? t.portions : basis.unit;
  return (
    <>
      <Card>
        <View style={styles.foodRow}>
          <Text variant="heading" style={styles.flex}>
            {basis.name}
          </Text>
          {canChange && <Button label={t.change} variant="ghost" onPress={onChange} />}
        </View>
        {basis.foodId === null && <Text variant="caption">{t.removedFood}</Text>}
        {basis.servingSize !== null && (
          <View style={styles.units} accessibilityRole="radiogroup">
            <UnitOption
              label={basis.unit}
              selected={!portions}
              onPress={() => togglePortions(false)}
            />
            <UnitOption
              label={t.portions}
              selected={portions}
              onPress={() => togglePortions(true)}
            />
          </View>
        )}
        <TextField
          label={`${t.quantity} (${unitLabel})`}
          value={quantityText}
          onChangeText={setQuantityText}
          keyboardType="decimal-pad"
          error={errors.quantity}
          helper={
            portions && basis.servingSize
              ? t.portionOf(formatNumber(basis.servingSize), basis.unit)
              : undefined
          }
          required
        />
        <Select
          label={t.meal}
          value={meal}
          options={MEALS.map((value) => ({ value, label: t.meals[value] }))}
          onChange={setMeal}
          error={errors.meal}
        />
        <View style={styles.dateField}>
          <Text variant="label">{t.date}</Text>
          <DateNav date={date} onChange={setDate} />
          {errors.date && <Text tone="danger">{errors.date}</Text>}
        </View>
      </Card>
      {preview && (
        <Card title={t.preview}>
          <Text
            variant="bodyStrong"
            accessibilityLabel={`${t.preview}: ${t.previewLabel(
              formatNumber(Math.round(preview.kcal)),
              formatNumber(Math.round(preview.proteinG * 10) / 10),
              formatNumber(Math.round(preview.carbsG * 10) / 10),
              formatNumber(Math.round(preview.fatG * 10) / 10),
            )}`}
          >
            {t.previewLabel(
              formatNumber(Math.round(preview.kcal)),
              formatNumber(Math.round(preview.proteinG * 10) / 10),
              formatNumber(Math.round(preview.carbsG * 10) / 10),
              formatNumber(Math.round(preview.fatG * 10) / 10),
            )}
          </Text>
        </Card>
      )}
      {alert && <FormAlert tone="danger" message={alert} />}
      <Button label={t.save} onPress={save} loading={saving} fullWidth />
      {log && (
        <Button
          label={t.deleteLog}
          icon={Trash2}
          variant="ghost"
          onPress={() => setConfirmDelete(true)}
          fullWidth
        />
      )}
      <ConfirmModal
        visible={confirmDelete}
        title={t.deleteLogTitle}
        message={t.deleteLogMessage}
        confirmLabel={t.deleteLog}
        destructive
        loading={deleting}
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}

function UnitOption({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={label}
      aria-checked={selected}
      style={[styles.unit, selected && styles.unitSelected]}
    >
      <Text variant="label" tone={selected ? 'primary' : 'default'}>
        {label}
      </Text>
    </Pressable>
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
  flex: { flex: 1 },
  option: {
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
  foodRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  units: { flexDirection: 'row', gap: space.xs },
  unit: {
    minHeight: minTouchTarget,
    justifyContent: 'center',
    paddingHorizontal: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  unitSelected: { borderColor: colors.primaryStrong, backgroundColor: colors.primarySoft },
  dateField: { gap: space.xs / 2 },
});
