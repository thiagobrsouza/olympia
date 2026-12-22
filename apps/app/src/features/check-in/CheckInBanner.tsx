import { CalendarClock } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { messages } from '../../i18n/pt-BR';
import { colors, radius, space } from '../../theme';
import { Button, Text } from '../../ui';

const t = messages.checkIn;

/** Aviso de 30 dias (H16, ADR-012), no Início e no Perfil. */
export function CheckInBanner({ onPress }: { onPress: () => void }) {
  return (
    <View style={styles.banner} accessibilityRole="summary">
      <CalendarClock size={24} color={colors.warning} />
      <View style={styles.body}>
        <Text variant="bodyStrong">{t.dueTitle}</Text>
        <Text tone="muted">{t.dueDescription}</Text>
        <Button label={t.start} variant="secondary" onPress={onPress} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    gap: space.sm,
    alignSelf: 'stretch',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.warning,
    padding: space.sm,
  },
  body: { flex: 1, gap: space.xs, alignItems: 'flex-start' },
});
