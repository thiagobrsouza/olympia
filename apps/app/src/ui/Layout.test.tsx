import { render, screen } from '@testing-library/react-native';
import { Plus } from 'lucide-react-native';
import { Button } from './Button';
import { MAX_FONT_SCALE, Text } from './Text';
import { NARROW_WIDTH, textWidth } from './useNarrow';
import { Values } from './Values';

describe('textos que não quebram (celular com fonte ampliada)', () => {
  it('nowrap deixa o texto em uma linha e sem encolher', async () => {
    await render(<Text nowrap>66,9 kg</Text>);
    const text = screen.getByText('66,9 kg');
    expect(text.props.numberOfLines).toBe(1);
    expect(text).toHaveStyle({ flexShrink: 0 });
  });

  it('todo texto tem teto de ampliação da fonte do sistema', async () => {
    await render(<Text>Alimentos</Text>);
    expect(screen.getByText('Alimentos').props.maxFontSizeMultiplier).toBe(MAX_FONT_SCALE);
  });

  it('Values empilha os valores, cada um em uma linha', async () => {
    await render(<Values primary="150 kcal" secondary="50 g" />);
    expect(screen.getByText('150 kcal').props.numberOfLines).toBe(1);
    expect(screen.getByText('50 g').props.numberOfLines).toBe(1);
  });

  it('Values sem valor secundário mostra só o principal', async () => {
    await render(<Values primary="88 kcal" />);
    expect(screen.getByText('88 kcal')).toBeOnTheScreen();
  });

  it('botão só com ícone continua com o nome para leitores de tela', async () => {
    await render(<Button label="Registrar" icon={Plus} iconOnly onPress={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Registrar' })).toBeOnTheScreen();
    expect(screen.queryByText('Registrar')).not.toBeOnTheScreen();
  });

  it('sem ícone, iconOnly é ignorado e o texto aparece', async () => {
    await render(<Button label="Registrar" iconOnly onPress={jest.fn()} />);
    expect(screen.getByText('Registrar')).toBeOnTheScreen();
  });

  it('a largura útil considera a fonte ampliada, com o mesmo teto', () => {
    expect(textWidth(360, 1)).toBe(360);
    expect(textWidth(360, 0.85)).toBe(360);
    expect(textWidth(420, 1.4)).toBe(300);
    expect(textWidth(420, 2)).toBe(300);
    expect(textWidth(360, 1.3)).toBeLessThan(NARROW_WIDTH);
    expect(textWidth(412, 1)).toBeGreaterThanOrEqual(NARROW_WIDTH);
  });
});
