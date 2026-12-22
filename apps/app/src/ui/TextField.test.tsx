import { render, screen, userEvent } from '@testing-library/react-native';
import { useState } from 'react';
import { TextField } from './TextField';

function Controlled(props: { error?: string; helper?: string; editable?: boolean }) {
  const [value, setValue] = useState('');
  return <TextField label="E-mail" value={value} onChangeText={setValue} required {...props} />;
}

describe('TextField', () => {
  it('tem rótulo visível acessível e recebe digitação', async () => {
    const user = userEvent.setup();
    await render(<Controlled />);
    expect(screen.getByText('E-mail (obrigatório)')).toBeOnTheScreen();
    const input = screen.getByLabelText('E-mail');
    await user.type(input, 'a@b.co');
    expect(input).toHaveDisplayValue('a@b.co');
  });

  it('mostra a ajuda quando não há erro', async () => {
    await render(<Controlled helper="Usamos para entrar na sua conta." />);
    expect(screen.getByText('Usamos para entrar na sua conta.')).toBeOnTheScreen();
  });

  it('mostra o erro como alerta e no lugar da ajuda', async () => {
    await render(<Controlled error="E-mail inválido" helper="ajuda" />);
    expect(screen.getByRole('alert')).toHaveTextContent('E-mail inválido');
    expect(screen.queryByText('ajuda')).toBeNull();
  });

  it('reage ao foco e à perda de foco', async () => {
    const user = userEvent.setup();
    const onFocus = jest.fn();
    const onBlur = jest.fn();
    await render(<TextField label="Nome" onFocus={onFocus} onBlur={onBlur} />);
    const input = screen.getByLabelText('Nome');
    await user.type(input, 'a');
    expect(onFocus).toHaveBeenCalled();
    expect(onBlur).toHaveBeenCalled();
  });

  it('pode ser somente leitura', async () => {
    await render(<Controlled editable={false} />);
    expect(screen.getByLabelText('E-mail')).toBeDisabled();
  });
});
