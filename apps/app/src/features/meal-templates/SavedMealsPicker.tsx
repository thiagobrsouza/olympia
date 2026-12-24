import { ChevronRight } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { messages } from '../../i18n/pt-BR';
import type { MealTemplate } from '../../lib/api';
import { colors, minTouchTarget, radius, space } from '../../theme';
import { Badge, Card, Text } from '../../ui';
import { formatNumber } from '../profile/format';
import { useSession } from '../session/session';

const t = messages.mealTemplates;

/**
 * Refeições salvas dentro de "Registrar alimento" (H10): registrar o lanche de sempre a partir
 * do Início, sem ir até Alimentos. Sem refeições salvas (ou sem conexão), não aparece.
 */
export function SavedMealsPicker({ onPick }: { onPick: (template: MealTemplate) => void }) {
  const { client } = useSession();
  const [templates, setTemplates] = useState<MealTemplate[]>([]);

  useEffect(() => {
    let active = true;
    client.listMealTemplates().then(
      (items) => active && setTemplates(items),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [client]);

  if (templates.length === 0) return null;
  return (
    <Card title={t.savedTitle} accent="secondary">
      <Text variant="caption">{t.savedHint}</Text>
      {templates.map((template) => {
        const summary = t.summary(
          template.items.length,
          formatNumber(Math.round(template.totals.kcal)),
        );
        return (
          <Pressable
            key={template.id}
            onPress={() => onPick(template)}
            accessibilityRole="button"
            accessibilityLabel={`${template.name}, ${summary}${template.needsReview ? `, ${t.needsReview}` : ''}`}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          >
            <View style={styles.text}>
              <Text variant="bodyStrong">{template.name}</Text>
              <Text variant="caption">{summary}</Text>
            </View>
            {template.needsReview && <Badge label={t.needsReview} tone="warning" />}
            <ChevronRight size={20} color={colors.primaryStrong} />
          </Pressable>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: minTouchTarget,
    paddingVertical: space.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    borderRadius: radius.md,
  },
  pressed: { opacity: 0.8 },
  text: { flex: 1, gap: space.xs / 2 },
});
