import {
  FOOD_UNITS,
  foodInputSchema,
  hasMacroMismatch,
  kcalFromMacros,
  type FoodInput,
  type FoodUnit,
} from '@olympia/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Camera, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import { ApiError, type ApiClient, type Food } from '../../lib/api';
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
import { formatNumber, parseDecimal, toFieldText } from '../profile/format';
import { useSession } from '../session/session';
import { FOODS_HREF, useBackToFoods } from './FoodDetailScreen';
import type { LabelReading } from './nutritionLabel';
import { SCAN_READY, scanNutritionLabel } from './scanLabel';

const t = messages.foods;
export const NEW_FOOD_ID = 'new';

const NUMBER_FIELDS = [
  'servingSize',
  'kcal100',
  'protein100',
  'carbs100',
  'fat100',
  'fiber100',
] as const;
type NumberField = (typeof NUMBER_FIELDS)[number];
type Values = { name: string; unit: FoodUnit } & Record<NumberField, string>;

const emptyValues: Values = {
  name: '',
  unit: 'g',
  servingSize: '100',
  kcal100: '',
  protein100: '',
  carbs100: '',
  fat100: '',
  fiber100: '',
};

const valuesOf = (food: Food): Values => ({
  name: food.name,
  unit: food.unit,
  servingSize: toFieldText(food.servingSize),
  kcal100: toFieldText(food.kcal100),
  protein100: toFieldText(food.protein100),
  carbs100: toFieldText(food.carbs100),
  fat100: toFieldText(food.fat100),
  fiber100: toFieldText(food.fiber100 ?? undefined),
});

/** Põe no formulário o que a foto da tabela leu (H21); o resto fica como estava. */
export function applyReading(values: Values, reading: LabelReading): Values {
  const next = { ...values, ...(reading.unit && { unit: reading.unit }) };
  for (const field of NUMBER_FIELDS) {
    const value = reading[field];
    if (value !== undefined) next[field] = toFieldText(value);
  }
  return next;
}

/** Foto da tabela só no app: na web não faz sentido (H21). */
const canScan = () => Platform.OS !== 'web';

/** Valida o formulário com as mesmas regras da API. */
export function validateFood(values: Values) {
  const numbers = Object.fromEntries(
    NUMBER_FIELDS.map((field) => [field, parseDecimal(values[field])]),
  );
  const parsed = foodInputSchema.safeParse({
    name: values.name,
    unit: values.unit,
    ...numbers,
    fiber100: numbers.fiber100 ?? null,
  });
  return parsed.success
    ? { data: parsed.data, errors: null }
    : { data: null, errors: zodFieldErrors(parsed.error) };
}

type Loaded =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'missing' }
  | { status: 'ready'; food: Food | null };

function subscribe(client: ApiClient, id: string, apply: (state: Loaded) => void) {
  let active = true;
  client.getFood(id).then(
    // Só os próprios são editáveis; um oficial aberto aqui conta como "não achado".
    (food) => active && apply(food.mine ? { status: 'ready', food } : { status: 'missing' }),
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

/** Meu alimento (H08): cadastrar, editar e excluir. */
export function FoodFormScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === NEW_FOOD_ID;
  const { client } = useSession();
  const back = useBackToFoods();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>(
    isNew ? { status: 'ready', food: null } : { status: 'loading' },
  );

  useEffect(() => {
    if (isNew) return;
    return subscribe(client, id, setLoaded);
  }, [client, id, isNew, attempt]);

  const retry = () => {
    setLoaded({ status: 'loading' });
    setAttempt((value) => value + 1);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <PageHeader
          title={isNew ? t.newTitle : t.editTitle}
          subtitle={t.formSubtitle}
          onBack={back}
        />
        {loaded.status === 'loading' && <Loading />}
        {loaded.status === 'error' && <ErrorState message={t.loadError} onRetry={retry} />}
        {loaded.status === 'missing' && (
          <EmptyState
            title={t.notFoundTitle}
            action={{ label: messages.common.back, onPress: back }}
          />
        )}
        {loaded.status === 'ready' && <FoodForm food={loaded.food} />}
      </ScrollView>
    </SafeAreaView>
  );
}

function FoodForm({ food }: { food: Food | null }) {
  const { client } = useSession();
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState<Values>(food ? valuesOf(food) : emptyValues);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<FoodInput | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanNotice, setScanNotice] = useState<string | null>(null);

  const set = (field: keyof Values) => (value: string) =>
    setValues((current) => ({ ...current, [field]: value }));

  async function send(input: FoodInput) {
    setSaving(true);
    try {
      const saved = food ? await client.updateFood(food.id, input) : await client.createFood(input);
      setPending(null);
      toast.show(t.saved);
      router.replace(`/foods/${saved.id}`);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'macro_mismatch') {
        setPending(input);
        return;
      }
      setPending(null);
      if (error instanceof ApiError) setErrors(error.fieldErrors);
      setAlert(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  function save() {
    setAlert(null);
    const result = validateFood(values);
    if (result.errors) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    // Macros incoerentes: pergunta antes de mandar (a API confere de novo).
    if (hasMacroMismatch(result.data)) setPending(result.data);
    else void send(result.data);
  }

  async function remove() {
    if (!food) return;
    setDeleting(true);
    try {
      await client.deleteFood(food.id);
      setConfirmDelete(false);
      toast.show(t.deleted);
      router.replace(FOODS_HREF);
    } catch (error) {
      setConfirmDelete(false);
      setAlert(errorMessage(error));
    } finally {
      setDeleting(false);
    }
  }

  async function scan() {
    setScanning(true);
    setScanNotice(null);
    const result = await scanNutritionLabel();
    setScanning(false);
    if (result.status === 'cancelled') return;
    if (result.status === 'read') {
      setValues((current) => applyReading(current, result.reading));
      setErrors({});
      setScanNotice(t.scanRead);
    } else {
      setScanNotice(result.status === 'denied' ? t.scanDenied : t.scanFailed);
    }
  }

  const numberField = (field: NumberField, label: string) => (
    <TextField
      key={field}
      label={label}
      value={values[field]}
      onChangeText={set(field)}
      error={errors[field]}
      keyboardType="decimal-pad"
      required={field !== 'fiber100'}
    />
  );

  return (
    <>
      {canScan() && !food && (
        <Button
          label={t.scanLabel}
          icon={Camera}
          variant="secondary"
          onPress={scan}
          loading={scanning}
          disabled={!SCAN_READY}
          accessibilityHint={SCAN_READY ? t.scanHint : t.scanBeta}
          fullWidth
        />
      )}
      {canScan() && !food && !SCAN_READY && (
        <Text variant="caption" style={styles.center}>
          {t.scanBeta}
        </Text>
      )}
      {scanNotice && <FormAlert tone="info" message={scanNotice} />}
      <Card>
        <TextField
          label={t.name}
          value={values.name}
          onChangeText={set('name')}
          error={errors.name}
          required
        />
        <Select
          label={t.unit}
          value={values.unit}
          options={FOOD_UNITS.map((unit) => ({ value: unit, label: t.units[unit] }))}
          onChange={set('unit')}
          error={errors.unit}
        />
        {numberField('servingSize', t.servingSize(values.unit))}
        {numberField('kcal100', t.kcal100)}
        {numberField('protein100', t.protein100)}
        {numberField('carbs100', t.carbs100)}
        {numberField('fat100', t.fat100)}
        {numberField('fiber100', t.fiber100)}
      </Card>
      {alert && <FormAlert tone="danger" message={alert} />}
      <Button label={t.save} onPress={save} loading={saving} fullWidth />
      {food && (
        <Button
          label={t.delete}
          icon={Trash2}
          variant="ghost"
          onPress={() => setConfirmDelete(true)}
          fullWidth
        />
      )}
      <ConfirmModal
        visible={pending !== null}
        title={t.mismatchTitle}
        message={
          pending
            ? t.mismatchMessage(
                formatNumber(Math.round(kcalFromMacros(pending))),
                formatNumber(pending.kcal100),
              )
            : ''
        }
        confirmLabel={t.mismatchConfirm}
        loading={saving}
        onConfirm={() => pending && send({ ...pending, confirmMacroMismatch: true })}
        onCancel={() => setPending(null)}
      />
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
  center: { textAlign: 'center' },
  safe: { flex: 1, backgroundColor: colors.bg },
  container: {
    padding: space.md,
    gap: space.md,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
});
