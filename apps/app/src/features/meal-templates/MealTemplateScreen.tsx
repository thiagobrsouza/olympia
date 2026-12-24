import {
  MEALS,
  mealSchema,
  mealTemplateInputSchema,
  nutrientsFor,
  quantitySchema,
  sumNutrients,
  todayInSaoPaulo,
  type FoodUnit,
  type Meal,
} from '@olympia/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Plus, Trash2, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import { ApiError, type ApiClient, type Food, type MealTemplate } from '../../lib/api';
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
import { FoodPicker, type FoodBasis } from '../diary/FoodLogScreen';
import { formatNumber, parseDecimal, toFieldText } from '../profile/format';
import { useSession } from '../session/session';
import { NEW_MEAL_TEMPLATE_ID } from './MealTemplatesList';

const t = messages.mealTemplates;

interface ItemDraft {
  key: string;
  foodId: string | null;
  name: string;
  unit: FoodUnit | null;
  quantityText: string;
  per100: FoodBasis['per100'] | null;
}

const draftsOf = (template: MealTemplate): ItemDraft[] =>
  template.items.map((item) => ({
    key: item.id,
    foodId: item.foodId,
    name: item.foodName,
    unit: item.unit,
    quantityText: toFieldText(item.quantity),
    per100: item.nutrients
      ? {
          kcal100: (item.nutrients.kcal / item.quantity) * 100,
          protein100: (item.nutrients.proteinG / item.quantity) * 100,
          carbs100: (item.nutrients.carbsG / item.quantity) * 100,
          fat100: (item.nutrients.fatG / item.quantity) * 100,
          fiber100:
            item.nutrients.fiberG === null ? null : (item.nutrients.fiberG / item.quantity) * 100,
        }
      : null,
  }));

const draftFromFood = (food: Food): ItemDraft => ({
  key: newId(),
  foodId: food.id,
  name: food.name,
  unit: food.unit,
  quantityText: toFieldText(food.servingSize),
  per100: {
    kcal100: food.kcal100,
    protein100: food.protein100,
    carbs100: food.carbs100,
    fat100: food.fat100,
    fiber100: food.fiber100,
  },
});

/** Assinatura do que é salvo: muda quando há edição pendente. */
const signature = (name: string, items: ItemDraft[]) =>
  JSON.stringify([
    name.trim(),
    items.map((item) => [item.foodId, parseDecimal(item.quantityText)]),
  ]);

type Loaded =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'missing' }
  | { status: 'ready'; template: MealTemplate | null };

async function load(client: ApiClient, id: string): Promise<Loaded> {
  if (id === NEW_MEAL_TEMPLATE_ID) return { status: 'ready', template: null };
  try {
    return { status: 'ready', template: await client.getMealTemplate(id) };
  } catch (error) {
    return error instanceof ApiError && [400, 404].includes(error.status)
      ? { status: 'missing' }
      : { status: 'error' };
  }
}

/** Minha refeição (H10): nome, alimentos com quantidades, total e registrar de uma vez. */
export function MealTemplateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { client } = useSession();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  const back = () => (router.canGoBack() ? router.back() : router.replace('/foods'));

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
        <PageHeader title={id === NEW_MEAL_TEMPLATE_ID ? t.newTitle : t.editTitle} onBack={back} />
        {loaded.status === 'loading' && <Loading />}
        {loaded.status === 'error' && <ErrorState message={t.loadError} onRetry={retry} />}
        {loaded.status === 'missing' && (
          <EmptyState title={t.notFound} action={{ label: messages.common.back, onPress: back }} />
        )}
        {loaded.status === 'ready' && (
          <MealTemplateForm
            template={loaded.template}
            onSaved={(template) => {
              if (!loaded.template) router.replace(`/foods/meals/${template.id}`);
              else setLoaded({ status: 'ready', template });
            }}
            onDeleted={() => router.replace('/foods')}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function MealTemplateForm({
  template,
  onSaved,
  onDeleted,
}: {
  template: MealTemplate | null;
  onSaved: (template: MealTemplate) => void;
  onDeleted: () => void;
}) {
  const { client } = useSession();
  const toast = useToast();
  const [name, setName] = useState(template?.name ?? '');
  const [items, setItems] = useState<ItemDraft[]>(template ? draftsOf(template) : []);
  const [picking, setPicking] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [itemErrors, setItemErrors] = useState<Record<string, string>>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const saved = template ? signature(template.name, draftsOf(template)) : null;
  const dirty = signature(name, items) !== saved;
  const hasRemoved = items.some((item) => item.per100 === null);
  const totals = sumNutrients(
    items.flatMap((item) => {
      const quantity = parseDecimal(item.quantityText);
      return item.per100 && quantity && !Number.isNaN(quantity)
        ? [nutrientsFor(item.per100, quantity)]
        : [];
    }),
  );

  const updateItem = (key: string, quantityText: string) =>
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, quantityText } : item)),
    );
  const removeItem = (key: string) =>
    setItems((current) => current.filter((item) => item.key !== key));

  async function save() {
    setAlert(null);
    if (hasRemoved) {
      setAlert(t.removedFood);
      return;
    }
    const nextItemErrors: Record<string, string> = {};
    const parsedItems = items.map((item) => {
      const result = quantitySchema.safeParse(parseDecimal(item.quantityText));
      if (!result.success) nextItemErrors[item.key] = result.error.issues[0]!.message;
      return { foodId: item.foodId!, quantity: result.data ?? 0 };
    });
    const parsed = mealTemplateInputSchema.safeParse({ name, items: parsedItems });
    setItemErrors(nextItemErrors);
    if (!parsed.success || Object.keys(nextItemErrors).length > 0) {
      setErrors(parsed.success ? {} : zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const result = template
        ? await client.updateMealTemplate(template.id, parsed.data)
        : await client.createMealTemplate(parsed.data);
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
    if (!template) return;
    setDeleting(true);
    try {
      await client.deleteMealTemplate(template.id);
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

  const round1 = (value: number) => formatNumber(Math.round(value * 10) / 10);
  const totalsText = t.totalsLabel(
    formatNumber(Math.round(totals.kcal)),
    round1(totals.proteinG),
    round1(totals.carbsG),
    round1(totals.fatG),
  );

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
      </Card>
      <Card title={t.items}>
        {items.length === 0 && <Text tone={errors.items ? 'danger' : 'muted'}>{t.noItems}</Text>}
        {items.map((item) => (
          <View key={item.key} style={styles.item}>
            <View style={styles.itemHeader}>
              <Text variant="bodyStrong" style={styles.flex}>
                {item.name}
              </Text>
              <Pressable
                onPress={() => removeItem(item.key)}
                accessibilityRole="button"
                accessibilityLabel={t.removeItem(item.name)}
                style={styles.iconButton}
              >
                <X size={20} color={colors.textMuted} />
              </Pressable>
            </View>
            {item.per100 === null ? (
              <Badge label={messages.mealTemplates.needsReview} tone="warning" />
            ) : (
              <TextField
                label={t.quantityOf(item.name, item.unit ?? 'g')}
                value={item.quantityText}
                onChangeText={(text) => updateItem(item.key, text)}
                keyboardType="decimal-pad"
                error={itemErrors[item.key]}
              />
            )}
          </View>
        ))}
        {hasRemoved && <Text tone="warning">{t.removedFood}</Text>}
        {picking ? (
          <>
            <FoodPicker
              onPick={(food) => {
                setItems((current) => [...current, draftFromFood(food)]);
                setPicking(false);
              }}
            />
            <Button label={t.cancelAdd} variant="ghost" onPress={() => setPicking(false)} />
          </>
        ) : (
          <Button
            label={t.addFood}
            icon={Plus}
            variant="secondary"
            onPress={() => setPicking(true)}
          />
        )}
      </Card>
      <Card title={t.totals}>
        <Text variant="bodyStrong" accessibilityLabel={`${t.totals}: ${totalsText}`}>
          {totalsText}
        </Text>
      </Card>
      {alert && <FormAlert tone="danger" message={alert} />}
      <Button label={t.save} onPress={save} loading={saving} fullWidth />
      {template && (
        <LogTemplate
          key={saved}
          template={template}
          blocked={dirty ? t.saveFirst : hasRemoved ? t.removedFood : null}
        />
      )}
      {template && (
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

/** Registrar todos os itens de uma vez (H10), escolhendo refeição e data. */
export function LogTemplate({
  template,
  blocked,
  initialMeal = null,
  initialDate,
  onLogged,
}: {
  template: MealTemplate;
  blocked: string | null;
  /** Vindo do Início, a refeição e a data já chegam escolhidas. */
  initialMeal?: Meal | null;
  initialDate?: string;
  onLogged?: () => void;
}) {
  const { client } = useSession();
  const toast = useToast();
  const [meal, setMeal] = useState<Meal | null>(initialMeal);
  const [date, setDate] = useState(() => initialDate ?? todayInSaoPaulo());
  const [error, setError] = useState<string | undefined>();
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // IDs gerados uma vez por registro: tentar de novo não duplica.
  const [ids, setIds] = useState(() => template.items.map(() => newId()));

  async function log() {
    setAlert(null);
    const chosen = mealSchema.safeParse(meal);
    if (!chosen.success) {
      setError(chosen.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      const result = await client.logMealTemplate(template.id, { date, meal: chosen.data, ids });
      toast.show(result === 'queued' ? messages.offline.queued : t.logged);
      setIds(template.items.map(() => newId()));
      onLogged?.();
    } catch (failure) {
      setAlert(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={t.logTitle}>
      <Text variant="caption">{t.logHint}</Text>
      <Select
        label={messages.diary.meal}
        value={meal}
        options={MEALS.map((value) => ({ value, label: messages.diary.meals[value] }))}
        onChange={setMeal}
        error={error}
      />
      <View style={styles.dateField}>
        <Text variant="label">{messages.diary.date}</Text>
        <DateNav date={date} onChange={setDate} />
      </View>
      {blocked && <Text tone="warning">{blocked}</Text>}
      {alert && <FormAlert tone="danger" message={alert} />}
      <Button
        label={t.log}
        variant="secondary"
        onPress={log}
        loading={busy}
        disabled={blocked !== null}
        fullWidth
      />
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
  flex: { flex: 1 },
  item: {
    gap: space.xs / 2,
    paddingVertical: space.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  itemHeader: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  iconButton: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateField: { gap: space.xs / 2 },
});
