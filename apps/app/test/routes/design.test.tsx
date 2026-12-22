import { screen } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import DesignRoute from '../../app/_design';
import { SessionProvider } from '../../src/features/session/session';
import { ToastProvider } from '../../src/ui';

const routes = {
  _layout: () => (
    <SessionProvider>
      <ToastProvider>
        <Slot />
      </ToastProvider>
    </SessionProvider>
  ),
  index: () => <Text>início</Text>,
  _design: DesignRoute,
};

/** Simula build de produção (__DEV__ = false) ou desenvolvimento. */
const setDev = (value: boolean) => Object.assign(globalThis, { __DEV__: value });

describe('rota /_design', () => {
  const originalDev = __DEV__;
  afterEach(() => {
    setDev(originalDev);
  });

  it('mostra o catálogo em desenvolvimento', async () => {
    await renderRouter(routes, { initialUrl: '/_design' });
    expect(await screen.findByRole('header', { name: 'Catálogo de design' })).toBeOnTheScreen();
  });

  it('redireciona para o início fora do desenvolvimento', async () => {
    setDev(false);
    await renderRouter(routes, { initialUrl: '/_design' });
    expect(await screen.findByText('início')).toBeOnTheScreen();
    expect(screen.queryByText('Catálogo de design')).toBeNull();
  });
});
