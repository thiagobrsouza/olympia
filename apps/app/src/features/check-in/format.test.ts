import { formatDelta } from './format';

describe('formatDelta', () => {
  it('usa sinal de menos, mais e a unidade da medida', () => {
    expect(formatDelta(-2.4, 'weightKg')).toBe('−2,4 kg');
    expect(formatDelta(1, 'waistCm')).toBe('+1 cm');
    expect(formatDelta(0, 'bodyFatPct')).toBe('0 %');
  });
});
