import { Stack } from 'expo-router';
import { AreaGate } from '../../src/features/session/AreaGate';

/** Telas do perfil abertas por cima das abas (ex.: Meus dados e metas). */
export default function ProfileStackLayout() {
  return (
    <AreaGate area="app">
      <Stack screenOptions={{ headerShown: false }} />
    </AreaGate>
  );
}
