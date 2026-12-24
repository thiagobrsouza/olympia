// Regras de conta compartilhadas entre a API e o app (mesmas validações e mensagens nos dois lados).
import { z } from 'zod';

/** Versão atual dos Termos de Uso e da Política de Privacidade (ADR-017: nova versão pede novo aceite). */
export const TERMS_VERSION = '2026-12-22';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/** Prazo para usar o app sem confirmar o e-mail (H01). */
export const EMAIL_VERIFICATION_GRACE_DAYS = 7;

export const emailSchema = z
  .string({ error: 'Informe seu e-mail.' })
  .trim()
  .toLowerCase()
  .min(1, 'Informe seu e-mail.')
  .pipe(z.email({ error: 'Esse e-mail não parece válido.' }).max(254));

export const newPasswordSchema = z
  .string({ error: 'Crie uma senha.' })
  .min(PASSWORD_MIN_LENGTH, `A senha precisa ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`)
  .max(PASSWORD_MAX_LENGTH, `A senha pode ter no máximo ${PASSWORD_MAX_LENGTH} caracteres.`);

export const nameSchema = z
  .string({ error: 'Diga como quer ser chamado.' })
  .trim()
  .min(1, 'Diga como quer ser chamado.')
  .max(80, 'Use no máximo 80 caracteres.');

export const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: newPasswordSchema,
  isAdult: z.literal(true, { error: 'O Olympia é só para maiores de 18 anos.' }),
  acceptTerms: z.literal(true, { error: 'Aceite os Termos de Uso para continuar.' }),
  acceptHealthData: z.literal(true, {
    error: 'Autorize o tratamento dos dados de saúde para continuar.',
  }),
  termsVersion: z.string().max(32),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string({ error: 'Informe sua senha.' })
    .min(1, 'Informe sua senha.')
    .max(PASSWORD_MAX_LENGTH),
});

export const emailOnlySchema = z.object({ email: emailSchema });

/** Token de link enviado por e-mail (43 caracteres base64url). */
export const linkTokenSchema = z.string().min(20).max(200);

export const resetPasswordSchema = z.object({
  token: linkTokenSchema,
  password: newPasswordSchema,
});

/** Dados de acesso (H22, ADR-037). */
export const updateNameSchema = z.object({ name: nameSchema });

const currentPasswordSchema = z
  .string({ error: 'Informe sua senha atual.' })
  .min(1, 'Informe sua senha atual.')
  .max(PASSWORD_MAX_LENGTH);

/** Sem senha atual só a conta que entra apenas com o Google (cria a primeira senha). */
export const changePasswordSchema = z.object({
  currentPassword: currentPasswordSchema.optional(),
  newPassword: newPasswordSchema,
  /** Sessão deste aparelho, que continua aberta (no nativo; na web vem do cookie). */
  refreshToken: z.string().max(200).optional(),
});

export const changeEmailSchema = z.object({
  newEmail: emailSchema,
  password: currentPasswordSchema,
});

export const confirmEmailChangeSchema = z.object({ token: linkTokenSchema });

export type RegisterInput = z.input<typeof registerSchema>;
export type ChangePasswordInput = z.input<typeof changePasswordSchema>;
export type ChangeEmailInput = z.input<typeof changeEmailSchema>;
export type LoginInput = z.input<typeof loginSchema>;

/** Confirmar a exclusão da conta com a senha (H17). */
export const deleteAccountSchema = z.object({
  password: z
    .string({ error: 'Informe sua senha.' })
    .min(1, 'Informe sua senha.')
    .max(PASSWORD_MAX_LENGTH),
});
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;

/** ID token que o app recebe do Google (H04). */
export const googleIdTokenSchema = z
  .string({ error: 'Não deu para entrar com o Google.' })
  .min(1, 'Não deu para entrar com o Google.')
  .max(4096);

export const googleSignInSchema = z.object({ idToken: googleIdTokenSchema });
export type GoogleSignInInput = z.infer<typeof googleSignInSchema>;

/** Corpo de DELETE /me: senha, ou novo login no Google para conta sem senha (H17). */
export const deleteAccountRequestSchema = z
  .object({
    password: z.string().max(PASSWORD_MAX_LENGTH).optional(),
    googleIdToken: googleIdTokenSchema.optional(),
  })
  .refine((body) => Boolean(body.password) || Boolean(body.googleIdToken), {
    path: ['password'],
    message: 'Informe sua senha.',
  });
export type DeleteAccountRequest = z.infer<typeof deleteAccountRequestSchema>;

export const CONSENT_KINDS = ['terms', 'health_data'] as const;
export type ConsentKind = (typeof CONSENT_KINDS)[number];

/** Novo aceite (ADR-017): só a versão vigente dos termos. */
export const consentInputSchema = z.object({
  kind: z.enum(CONSENT_KINDS, { error: 'Escolha o aceite.' }),
  version: z.literal(TERMS_VERSION, { error: 'Esta versão dos termos não está mais em vigor.' }),
});
export type ConsentInput = z.infer<typeof consentInputSchema>;
