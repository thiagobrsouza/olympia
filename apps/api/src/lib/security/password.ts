// Hash de senha com Argon2id (ADR-007). Parâmetros mínimos recomendados pela OWASP.
import { hash, verify } from '@node-rs/argon2';

const OPTIONS = {
  algorithm: 2 /* Argon2id */,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export const hashPassword = (password: string) => hash(password, OPTIONS);

/** Compara a senha com o hash; hash ausente ou malformado conta como senha errada. */
export async function verifyPassword(passwordHash: string | null, password: string) {
  if (!passwordHash) return false;
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

let dummyHash: Promise<string> | undefined;

/**
 * Gasta o mesmo tempo de uma verificação real quando o e-mail não existe,
 * para o tempo de resposta não revelar quais contas existem.
 */
export async function simulatePasswordCheck(password: string): Promise<false> {
  dummyHash ??= hashPassword('senha-que-nao-existe');
  await verifyPassword(await dummyHash, password);
  return false;
}
