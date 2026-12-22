import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { messages } from '../i18n/pt-BR';
import { colors, minTouchTarget, radius, space } from '../theme';
import { Text } from './Text';

export interface PaginationProps {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}

/** Paginação simples: anterior, "Página X de Y" e próxima. */
export function Pagination({ page, totalPages, onChange }: PaginationProps) {
  if (totalPages <= 1) return null;
  const canPrev = page > 1;
  const canNext = page < totalPages;
  return (
    <View style={styles.container}>
      <PageButton
        label={messages.ui.previousPage}
        disabled={!canPrev}
        onPress={() => onChange(page - 1)}
        direction="prev"
      />
      <Text variant="label" accessibilityLiveRegion="polite">
        {messages.ui.pageOf(page, totalPages)}
      </Text>
      <PageButton
        label={messages.ui.nextPage}
        disabled={!canNext}
        onPress={() => onChange(page + 1)}
        direction="next"
      />
    </View>
  );
}

function PageButton({
  label,
  disabled,
  onPress,
  direction,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
  direction: 'prev' | 'next';
}) {
  const Icon = direction === 'prev' ? ChevronLeft : ChevronRight;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={[styles.button, disabled && styles.disabled]}
    >
      <Icon size={22} color={colors.primaryStrong} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  button: {
    width: minTouchTarget,
    height: minTouchTarget,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.4 },
});
