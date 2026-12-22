import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema, resetPasswordSchema, TERMS_VERSION } from './auth.ts';

const valid = {
  name: '  Ana Souza ',
  email: ' Ana@Exemplo.COM ',
  password: '12345678',
  isAdult: true,
  acceptTerms: true,
  acceptHealthData: true,
  termsVersion: TERMS_VERSION,
};

describe('registerSchema', () => {
  it('normaliza nome e e-mail', () => {
    const parsed = registerSchema.parse(valid);
    expect(parsed.name).toBe('Ana Souza');
    expect(parsed.email).toBe('ana@exemplo.com');
  });

  it.each([
    ['email', 'ana@', 'Esse e-mail não parece válido.'],
    ['password', '1234567', 'A senha precisa ter pelo menos 8 caracteres.'],
    ['name', '   ', 'Diga como quer ser chamado.'],
    ['isAdult', false, 'O Olympia é só para maiores de 18 anos.'],
    ['acceptTerms', false, 'Aceite os Termos de Uso para continuar.'],
    ['acceptHealthData', false, 'Autorize o tratamento dos dados de saúde para continuar.'],
  ])('recusa %s inválido com mensagem clara', (field, value, message) => {
    const result = registerSchema.safeParse({ ...valid, [field]: value });
    expect(result.success).toBe(false);
    expect(result.error?.issues.find((issue) => issue.path[0] === field)?.message).toBe(message);
  });
});

describe('loginSchema e resetPasswordSchema', () => {
  it('exige senha no login, mas sem regra de tamanho mínimo', () => {
    expect(loginSchema.safeParse({ email: 'a@b.co', password: '1' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
  });

  it('nova senha segue a regra de 8 caracteres', () => {
    const token = 'x'.repeat(43);
    expect(resetPasswordSchema.safeParse({ token, password: 'curta' }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ token, password: 'boa-senha' }).success).toBe(true);
  });
});
