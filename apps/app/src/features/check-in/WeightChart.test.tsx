import { fireEvent, render, screen } from '@testing-library/react-native';
import { WeightChart } from './WeightChart';

describe('WeightChart', () => {
  it('desenha a linha depois de saber a largura, com rótulos de peso e data', async () => {
    await render(
      <WeightChart
        points={[
          { date: '2026-10-01', weightKg: 80 },
          { date: '2026-11-01', weightKg: 78.5 },
          { date: '2026-12-01', weightKg: 77.6 },
        ]}
      />,
    );
    const chart = screen.getByLabelText(
      'Gráfico de peso: de 80 kg em 01/10/2026 a 77,6 kg em 01/12/2026',
    );
    // O SVG só é desenhado depois de saber a largura disponível.
    expect(JSON.stringify(screen.toJSON())).not.toContain('RNSVG');
    await fireEvent(chart, 'layout', { nativeEvent: { layout: { width: 320, height: 180 } } });
    const drawn = JSON.stringify(screen.toJSON());
    for (const label of ['81 kg', '76 kg', '01/10', '01/12']) expect(drawn).toContain(label);
    expect(drawn).toContain('RNSVGCircle');
  });
});
