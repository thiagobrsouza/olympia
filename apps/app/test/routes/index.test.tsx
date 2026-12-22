import { screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import RootLayout from '../../app/_layout';

describe('Layout raiz', () => {
  it('carrega as fontes e renderiza as rotas', async () => {
    await renderRouter({ _layout: RootLayout, index: () => <Text>rota inicial</Text> });
    expect(await screen.findByText('rota inicial')).toBeOnTheScreen();
  });
});
