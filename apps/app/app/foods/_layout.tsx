import { Stack } from 'expo-router';
import { AreaGate } from '../../src/features/session/AreaGate';

/** Telas de alimento abertas por cima das abas (detalhe e meu alimento). */
export default function FoodsStackLayout() {
  return (
    <AreaGate area="app">
      <Stack screenOptions={{ headerShown: false }} />
    </AreaGate>
  );
}
