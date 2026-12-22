// Criptografia de campo AES-256-GCM para dados de saúde (ADR-016).
// Formato: [versão 1 byte][IV 12 bytes][tag 16 bytes][texto cifrado].
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const VERSION = 1;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const HEADER = 1 + IV_LENGTH + TAG_LENGTH;

export class DecryptionError extends Error {
  constructor() {
    super('Não foi possível ler um dado protegido (chave errada ou dado adulterado).');
  }
}

export function createFieldCipher(key: Buffer) {
  if (key.length !== 32) throw new RangeError('A chave AES-256 precisa ter 32 bytes.');
  return {
    encrypt(plaintext: string): Buffer {
      const iv = randomBytes(IV_LENGTH);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
      return Buffer.concat([Buffer.from([VERSION]), iv, cipher.getAuthTag(), body]);
    },
    decrypt(data: Buffer): string {
      if (data.length < HEADER || data[0] !== VERSION) throw new DecryptionError();
      const iv = data.subarray(1, 1 + IV_LENGTH);
      const tag = data.subarray(1 + IV_LENGTH, HEADER);
      try {
        const decipher = createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(tag);
        return Buffer.concat([decipher.update(data.subarray(HEADER)), decipher.final()]).toString(
          'utf8',
        );
      } catch {
        throw new DecryptionError();
      }
    },
  };
}

export type FieldCipher = ReturnType<typeof createFieldCipher>;
