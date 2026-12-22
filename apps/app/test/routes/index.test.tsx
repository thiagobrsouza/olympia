import { render, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import RootLayout from '../../app/_layout';
import HomeScreen from '../../app/(tabs)/index';
import { SessionProvider } from '../../src/features/session/session';
import { createFakeClient } from '../fake-client';

const okFetch = () => {
  global.fetch = jest.fn(() =>
    Promise.resolve({ ok: true, json: () => Promise.resolve({ status: 'ok', db: 'ok' }) }),
  ) as unknown as typeof fetch;
};

describe('Tela inicial (olá mundo)', () => {
  it('mostra a marca e o status vindo da API', async () => {
    okFetch();
    await render(
      <SessionProvider initialSession={{ status: 'signedOut' }} client={createFakeClient()}>
        <HomeScreen />
      </SessionProvider>,
    );
    expect(screen.getByRole('header', { name: 'Olympia' })).toBeOnTheScreen();
    expect(await screen.findByText('API ok · banco ok')).toBeOnTheScreen();
  });
});

describe('Layout raiz', () => {
  it('carrega as fontes e renderiza as rotas', async () => {
    okFetch();
    await renderRouter({ _layout: RootLayout, index: () => <Text>rota inicial</Text> });
    expect(await screen.findByText('rota inicial')).toBeOnTheScreen();
  });
});
