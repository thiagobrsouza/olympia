import { Stack } from 'expo-router';
import { AreaGate } from '../../src/features/session/AreaGate';

/** Registros abertos por cima das abas (alimento e água), como modal. */
export default function LogLayout() {
  return (
    <AreaGate area="app">
      <Stack screenOptions={{ headerShown: false, presentation: 'modal' }} />
    </AreaGate>
  );
}
