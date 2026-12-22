import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { messages } from '../../i18n/pt-BR';
import type { ApiClient, MealTemplate } from '../../lib/api';
import { colors, minTouchTarget, radius, space } from '../../theme';
import { Badge, DataList, Text } from '../../ui';
import { formatNumber } from '../profile/format';
import { useSession } from '../session/session';

const t = messages.mealTemplates;
export const NEW_MEAL_TEMPLATE_ID = 'new';

type State =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; templates: MealTemplate[] };

function subscribe(client: ApiClient, apply: (state: State) => void) {
  let active = true;
  client.listMealTemplates().then(
    (templates) => active && apply({ status: 'ready', templates }),
    () => active && apply({ status: 'error' }),
  );
  return () => {
    active = false;
  };
}

/** Alimentos > Minhas refeições (H10): refeições padrão com o total de kcal. */
export function MealTemplatesList() {
  const router = useRouter();
  const { client } = useSession();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  // Cada tentativa gera um pedido novo.
  const request = useMemo(() => ({ client, attempt }), [client, attempt]);

  // Recarrega ao voltar da tela da refeição.
  useFocusEffect(useCallback(() => subscribe(request.client, setState), [request]));

  const retry = () => {
    setState({ status: 'loading' });
    setAttempt((value) => value + 1);
  };
  const create = () => router.push(`/foods/meals/${NEW_MEAL_TEMPLATE_ID}`);

  return (
    <DataList
      data={state.status === 'ready' ? state.templates : undefined}
      loading={state.status === 'loading'}
      error={state.status === 'error' ? t.loadError : null}
      onRetry={retry}
      keyExtractor={(template) => template.id}
      empty={{
        title: t.emptyTitle,
        description: t.emptyDescription,
        action: { label: t.create, onPress: create },
      }}
      renderItem={(template) => {
        const summary = t.summary(
          template.items.length,
          formatNumber(Math.round(template.totals.kcal)),
        );
        return (
          <Pressable
            onPress={() => router.push(`/foods/meals/${template.id}`)}
            accessibilityRole="button"
            accessibilityLabel={`${template.name}, ${summary}${template.needsReview ? `, ${t.needsReview}` : ''}`}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          >
            <View style={styles.text}>
              <Text variant="bodyStrong">{template.name}</Text>
              <Text variant="caption">{summary}</Text>
            </View>
            {template.needsReview && <Badge label={t.needsReview} tone="warning" />}
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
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
  text: { flex: 1, gap: space.xs / 2 },
});
