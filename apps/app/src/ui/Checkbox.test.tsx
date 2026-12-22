import { render, screen, userEvent } from '@testing-library/react-native';
import { Checkbox } from './Checkbox';

describe('Checkbox', () => {
  it('alterna o valor ao tocar e expõe o estado marcado', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const { rerender } = await render(
      <Checkbox label="Aceito os termos" checked={false} onChange={onChange} />,
    );
    const box = screen.getByRole('checkbox', { name: 'Aceito os termos' });
    expect(box).not.toBeChecked();
    await user.press(box);
    expect(onChange).toHaveBeenCalledWith(true);

    await rerender(<Checkbox label="Aceito os termos" checked onChange={onChange} />);
    expect(screen.getByRole('checkbox', { name: 'Aceito os termos' })).toBeChecked();
  });

  it('mostra erro e respeita o estado desabilitado', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    await render(
      <Checkbox label="Aceito" checked={false} onChange={onChange} disabled error="Obrigatório" />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Obrigatório');
    await user.press(screen.getByRole('checkbox', { name: 'Aceito' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});
