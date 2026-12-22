import { render, screen, userEvent } from '@testing-library/react-native';
import { ToastProvider } from '../../ui';
import { DesignCatalog } from './DesignCatalog';

describe('DesignCatalog', () => {
  it('mostra tokens e componentes base, e as interações funcionam', async () => {
    const user = userEvent.setup();
    await render(
      <ToastProvider>
        <DesignCatalog />
      </ToastProvider>,
    );
    for (const section of ['Cores', 'Tipografia', 'Espaçamento e cantos', 'Botões', 'Campos']) {
      expect(screen.getByRole('header', { name: section })).toBeOnTheScreen();
    }
    expect(screen.getByText('#B8500C')).toBeOnTheScreen();

    await user.type(screen.getByLabelText('Nome'), 'Ana');
    await user.press(screen.getByRole('checkbox', { name: 'Aceito os Termos de Uso' }));
    expect(screen.getByRole('checkbox', { name: 'Aceito os Termos de Uso' })).toBeChecked();

    await user.press(screen.getByRole('button', { name: /Objetivo/ }));
    await user.press(screen.getByRole('radio', { name: 'Manter' }));
    expect(screen.getByRole('button', { name: 'Objetivo: Manter' })).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Próxima página' }));
    expect(screen.getByText('Página 2 de 4')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Primário' }));
    await user.press(screen.getByRole('button', { name: 'Mostrar erro' }));
    expect(screen.getByText('Não deu para salvar.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Registrar' }));
    await user.press(screen.getByRole('button', { name: 'Tentar de novo' }));

    await user.press(screen.getByRole('button', { name: 'Abrir confirmação' }));
    await user.press(screen.getByRole('button', { name: 'Cancelar' }));
    await user.press(screen.getByRole('button', { name: 'Abrir confirmação' }));
    await user.press(screen.getByRole('button', { name: 'Excluir' }));
    expect(screen.getByText('Alimento excluído.')).toBeOnTheScreen();
  });
});
