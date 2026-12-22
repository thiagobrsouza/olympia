import { Stack } from 'expo-router';
import { AreaGate } from '../../src/features/session/AreaGate';

/** Exercício aberto por cima das abas (formulário e histórico de cargas). */
export default function ExercisesStackLayout() {
  return (
    <AreaGate area="app">
      <Stack screenOptions={{ headerShown: false }} />
    </AreaGate>
  );
}
