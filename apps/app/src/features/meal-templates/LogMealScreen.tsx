import { MEALS, type Meal } from '@olympia/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import { ApiError, type MealTemplate } from '../../lib/api';
import { colors, space } from '../../theme';
import { Card, EmptyState, ErrorState, Loading, PageHeader, Text } from '../../ui';
import { diaryDateParam } from '../diary/dates';
import { formatNumber } from '../profile/format';
import { useSession } from '../session/session';
import { LogTemplate } from './MealTemplateScreen';

const t = messages.mealTemplates;

type Loaded =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'missing' }
  | { status: 'ready'; template: MealTemplate };

/**
 * Registrar uma refeição salva a partir do Início (H10): mostra os itens e registra todos de
 * uma vez, com a refeição e a data que vieram do Início. Depois volta para o Início.
 */
export function LogMealScreen() {
  const params = useLocalSearchParams<{ id: string; date?: string; meal?: string }>();
  const router = useRouter();
  const { client } = useSession();
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const date = diaryDateParam(params.date);
  const meal: Meal | null = MEALS.find((value) => value === params.meal) ?? null;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  useEffect(() => {
    let active = true;
    client.getMealTemplate(params.id).then(
      (template) => active && setLoaded({ status: 'ready', template }),
      (error: unknown) =>
        active &&
        setLoaded({
          status: error instanceof ApiError && error.status === 404 ? 'missing' : 'error',
        }),
    );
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
        <PageHeader title={t.logSavedTitle} onBack={back} />
        {loaded.status === 'loading' && <Loading />}
        {loaded.status === 'error' && <ErrorState message={t.loadError} onRetry={retry} />}
        {loaded.status === 'missing' && (
          <EmptyState title={t.loadError} action={{ label: messages.common.back, onPress: back }} />
        )}
        {loaded.status === 'ready' && (
          <>
            <Card title={loaded.template.name}>
              {loaded.template.items.map((item) => (
                <Text key={item.id} tone={item.removed ? 'warning' : undefined}>
                  {item.removed
                    ? t.removedFood
                    : t.itemLine(item.foodName, formatNumber(item.quantity), item.unit ?? 'g')}
                </Text>
              ))}
              <Text variant="caption">
                {t.summary(
                  loaded.template.items.length,
                  formatNumber(Math.round(loaded.template.totals.kcal)),
                )}
              </Text>
            </Card>
            <LogTemplate
              template={loaded.template}
              blocked={loaded.template.needsReview ? t.removedFood : null}
              initialMeal={meal}
              initialDate={date}
              onLogged={back}
            />
          </>
        )}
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
});
