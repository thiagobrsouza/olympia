import { WifiOff } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import { colors, space } from '../../theme';
import { Text } from '../../ui';
import { useOnline, useOutbox } from './useOffline';

const t = messages.offline;

/** Aviso discreto no topo enquanto não há internet (H18). */
export function OfflineBanner() {
  const online = useOnline();
  const pending = useOutbox().filter((item) => item.status === 'pending').length;
  const insets = useSafeAreaInsets();
  if (online) return null;
  return (
    <View
      style={[styles.banner, { paddingTop: insets.top + space.xs }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <WifiOff size={16} color={colors.text} aria-hidden />
      <Text variant="caption" style={styles.text}>
        {pending > 0 ? t.bannerPending(pending) : t.banner}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    paddingBottom: space.xs,
    paddingHorizontal: space.md,
    backgroundColor: colors.border,
  },
  text: { color: colors.text },
});
