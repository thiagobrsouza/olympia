import { randomUUID } from 'expo-crypto';

/** ID gerado no aparelho para os registros do diário (PUT idempotente, fila offline H18). */
export const newId = (): string => randomUUID();
