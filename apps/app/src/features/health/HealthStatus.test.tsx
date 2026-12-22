import { render, screen, userEvent } from '@testing-library/react-native';
import { HealthStatus } from './HealthStatus';

const mockFetch = (impl: () => Promise<unknown>) => {
  global.fetch = jest.fn(impl) as unknown as typeof fetch;
};
const jsonResponse = (status: number, body: unknown) =>
  Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });

describe('HealthStatus', () => {
  it('mostra o estado de carregando enquanto a API não responde', async () => {
    mockFetch(() => new Promise(() => {}));
    await render(<HealthStatus baseUrl="http://api.test" />);
    expect(screen.getByText('Verificando a conexão…')).toBeOnTheScreen();
  });

  it('mostra "API ok · banco ok" quando a API e o banco respondem', async () => {
    mockFetch(() => jsonResponse(200, { status: 'ok', db: 'ok' }));
    await render(<HealthStatus baseUrl="http://api.test" />);
    expect(await screen.findByText('API ok · banco ok')).toBeOnTheScreen();
    expect(global.fetch).toHaveBeenCalledWith('http://api.test/health');
  });

  it('avisa quando o banco está fora do ar', async () => {
    mockFetch(() => jsonResponse(503, { status: 'error', db: 'error' }));
    await render(<HealthStatus baseUrl="http://api.test" />);
    expect(
      await screen.findByText('A API respondeu, mas o banco está fora do ar.'),
    ).toBeOnTheScreen();
  });

  it('mostra erro de conexão e permite tentar de novo', async () => {
    const user = userEvent.setup();
    mockFetch(() => Promise.reject(new Error('rede')));
    await render(<HealthStatus baseUrl="http://api.test" />);
    expect(await screen.findByText(/Não consegui falar com o servidor/)).toBeOnTheScreen();

    mockFetch(() => jsonResponse(200, { status: 'ok', db: 'ok' }));
    await user.press(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('API ok · banco ok')).toBeOnTheScreen();
  });
});
