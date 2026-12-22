import { Tabs } from 'expo-router';
import { Apple, Dumbbell, House, UserRound, type LucideIcon } from 'lucide-react-native';
import { Platform, useWindowDimensions, type ColorValue } from 'react-native';
import { AreaGate } from '../../src/features/session/AreaGate';
import { usesSidebar } from '../../src/features/shell/navigation';
import { messages } from '../../src/i18n/pt-BR';
import { colors, fonts, fontSizes } from '../../src/theme';

const icon =
  (Icon: LucideIcon) =>
  ({ color, size }: { color: ColorValue; size: number }) => (
    <Icon color={color as string} size={size} />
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
          tabBarLabelStyle: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.sm },
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            ...(sidebar ? { width: 240 } : { minHeight: 60 }),
          },
          sceneStyle: { backgroundColor: colors.bg },
        }}
      >
        <Tabs.Screen name="index" options={{ title: messages.nav.home, tabBarIcon: icon(House) }} />
        <Tabs.Screen
          name="foods"
          options={{ title: messages.nav.foods, tabBarIcon: icon(Apple) }}
        />
        <Tabs.Screen
          name="exercises"
          options={{ title: messages.nav.exercises, tabBarIcon: icon(Dumbbell) }}
        />
        <Tabs.Screen
          name="profile"
          options={{ title: messages.nav.profile, tabBarIcon: icon(UserRound) }}
        />
      </Tabs>
    </AreaGate>
  );
}
