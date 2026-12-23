import { Tabs } from 'expo-router';
import { Apple, Dumbbell, House, UserRound, type LucideIcon } from 'lucide-react-native';
import { Platform, StyleSheet, Text, useWindowDimensions, type ColorValue } from 'react-native';
import { AreaGate } from '../../src/features/session/AreaGate';
import { usesSidebar } from '../../src/features/shell/navigation';
import { messages } from '../../src/i18n/pt-BR';
import { colors, fonts, fontSizes, space } from '../../src/theme';
import { MAX_FONT_SCALE } from '../../src/ui';

const icon =
  (Icon: LucideIcon) =>
  ({ color, size }: { color: ColorValue; size: number }) => (
    <Icon color={color as string} size={size} />
  );

/** Rótulo da aba: uma linha só; se não couber (fonte do celular ampliada), a letra diminui. */
const label =
  (text: string, sidebar: boolean) =>
  ({ color }: { color: ColorValue }) => (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      style={[styles.label, sidebar && styles.sidebarLabel, { color }]}
    >
      {text}
    </Text>
  );

/** Abas principais. Na web larga (≥ 1024 px) viram barra lateral (03-design). */
export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const sidebar = usesSidebar(Platform.OS, width);
  return (
    <AreaGate area="app">
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarPosition: sidebar ? 'left' : 'bottom',
          tabBarVariant: sidebar ? 'material' : 'uikit',
          tabBarLabelPosition: sidebar ? 'beside-icon' : 'below-icon',
          tabBarActiveTintColor: colors.primaryStrong,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            ...(sidebar ? { width: 240 } : { minHeight: 60 }),
          },
          sceneStyle: { backgroundColor: colors.bg },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: messages.nav.home,
            tabBarLabel: label(messages.nav.home, sidebar),
            tabBarIcon: icon(House),
          }}
        />
        <Tabs.Screen
          name="foods"
          options={{
            title: messages.nav.foods,
            tabBarLabel: label(messages.nav.foods, sidebar),
            tabBarIcon: icon(Apple),
          }}
        />
        <Tabs.Screen
          name="exercises"
          options={{
            title: messages.nav.exercises,
            tabBarLabel: label(messages.nav.exercises, sidebar),
            tabBarIcon: icon(Dumbbell),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: messages.nav.profile,
            tabBarLabel: label(messages.nav.profile, sidebar),
            tabBarIcon: icon(UserRound),
          }}
        />
      </Tabs>
    </AreaGate>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.xs, lineHeight: 16 },
  /** Barra lateral da web: rótulo ao lado do ícone, no tamanho de antes. */
  sidebarLabel: { fontSize: fontSizes.sm, lineHeight: 20, marginLeft: space.md },
});
