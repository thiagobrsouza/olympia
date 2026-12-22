// Tokens opacos (refresh e links por e-mail): aleatórios, enviados só uma vez, guardados como hash.
import { createHash, randomBytes } from 'node:crypto';

/** 32 bytes aleatórios em base64url (256 bits). */
export const generateToken = () => randomBytes(32).toString('base64url');

/** SHA-256 em hex: o banco guarda só isto, nunca o token. */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
