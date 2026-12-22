import { render, screen, userEvent } from '@testing-library/react-native';
import { Select, type SelectOption } from './Select';

type Goal = 'lose' | 'maintain' | 'gain';
const options: SelectOption<Goal>[] = [
  { label: 'Perder peso', value: 'lose' },
  { label: 'Manter', value: 'maintain', description: 'Ficar onde estou' },
  { label: 'Ganhar massa', value: 'gain' },
];

describe('Select', () => {
  it('mostra o texto de ajuda quando nada foi escolhido', async () => {
    await render(<Select label="Objetivo" value={null} options={options} onChange={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Objetivo: Escolha uma opção' })).toBeOnTheScreen();
  });

  it('abre a lista e devolve a opção escolhida', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    await render(<Select label="Objetivo" value="lose" options={options} onChange={onChange} />);
    await user.press(screen.getByRole('button', { name: 'Objetivo: Perder peso' }));
    expect(screen.getByText('Ficar onde estou')).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Perder peso' })).toBeSelected();
    await user.press(screen.getByRole('radio', { name: 'Ganhar massa' }));
    expect(onChange).toHaveBeenCalledWith('gain');
  });

  it('fecha ao tocar fora e mostra erro', async () => {
    const user = userEvent.setup();
    await render(
      <Select
        label="Objetivo"
        value={null}
        options={options}
        onChange={jest.fn()}
        error="Escolha um"
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha um');
    await user.press(screen.getByRole('button', { name: /Objetivo/ }));
    await user.press(screen.getByLabelText('Fechar'));
    expect(screen.queryByRole('radio', { name: 'Manter' })).toBeNull();
  });
});
