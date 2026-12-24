// Regras de conta e sessão (H01–H03, ADR-007). As rotas só traduzem HTTP para estas funções.
import { randomUUID } from 'node:crypto';
import { EMAIL_VERIFICATION_GRACE_DAYS, TERMS_VERSION, type ConsentKind } from '@olympia/shared';
import { and, eq, gt, isNull, ne, sql } from 'drizzle-orm';
import type { FastifyBaseLogger } from 'fastify';
import type { Database } from '../../db/client.ts';
import {
  consents,
  emailTokens,
  profiles,
  refreshTokens,
  users,
  type EmailTokenKind,
} from '../../db/schema.ts';
import type { GoogleIdentity } from '../../lib/google/id-token.ts';
import type { Mailer } from '../../lib/mail/mailer.ts';
import {
  accountDeletedMessage,
  confirmEmailChangeMessage,
  emailChangeRequestedMessage,
  passwordChangedMessage,
  resetPasswordMessage,
  verifyEmailMessage,
} from '../../lib/mail/templates.ts';
import type { AccessTokens } from '../../lib/security/access-token.ts';
import {
  hashPassword,
  simulatePasswordCheck,
  verifyPassword,
} from '../../lib/security/password.ts';
import { generateToken, hashToken } from '../../lib/security/tokens.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
export const REFRESH_TOKEN_TTL_MS = 30 * DAY_MS;
export const EMAIL_LINK_TTL_MS = 30 * 60 * 1000;
const VERIFICATION_GRACE_MS = EMAIL_VERIFICATION_GRACE_DAYS * DAY_MS;

/** Passo do onboarding. Até a tabela de perfil existir (T023), toda conta começa no passo 1. */
export type OnboardingStep = 'profile' | 'goal' | 'targets' | 'done';

export interface Session {
  accessToken: string;
  refreshToken: string;
  userId: string;
}

export type LoginResult = Session | 'invalid' | 'email_not_verified';
export type RefreshResult = Session | 'invalid' | 'email_not_verified';
export type DeleteAccountResult =
  'deleted' | 'wrong_password' | 'password_required' | 'google_mismatch';
/** `needsConsent`: ainda não aceitou os termos vigentes (primeiro acesso pelo Google). */
export type GoogleSignInResult = (Session & { needsConsent: boolean }) | 'conflict';

export type ChangePasswordResult = 'changed' | 'wrong_password' | 'current_required';
export type EmailChangeResult = 'sent' | 'wrong_password' | 'google_account' | 'same_email';

/** Como a pessoa confirma a exclusão: senha, ou novo login no Google (conta sem senha). */
export type DeleteConfirmation = { password: string } | { google: GoogleIdentity };

interface Deps {
  database: Database;
  mailer: Mailer;
  accessTokens: AccessTokens;
  appUrl: string;
  log: FastifyBaseLogger;
}

type UserRow = typeof users.$inferSelect;

export function createAuthService({ database, mailer, accessTokens, appUrl, log }: Deps) {
  const { db } = database;

  const findByEmail = async (email: string) =>
    (await db.select().from(users).where(eq(users.email, email)).limit(1))[0];

  /** Conta sem e-mail confirmado depois do prazo de 7 dias precisa confirmar para entrar (H01). */
  const blockedByVerification = (user: UserRow) =>
    !user.emailVerifiedAt && Date.now() - user.createdAt.getTime() > VERIFICATION_GRACE_MS;

  /** Falha no envio não derruba a operação: a pessoa pode pedir o e-mail de novo. */
  async function sendSafely(send: () => Promise<void>, what: string) {
    try {
      await send();
    } catch (err) {
      log.error({ err }, `Falha ao enviar e-mail de ${what}`);
    }
  }

  /** Invalida os links anteriores do mesmo tipo e cria um novo (uso único, 30 min). */
  async function issueEmailToken(userId: string, kind: EmailTokenKind, newEmail?: string) {
    const token = generateToken();
    await db.transaction(async (tx) => {
      await tx
        .update(emailTokens)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(emailTokens.userId, userId),
            eq(emailTokens.kind, kind),
            isNull(emailTokens.usedAt),
          ),
        );
      await tx.insert(emailTokens).values({
        userId,
        kind,
        tokenHash: hashToken(token),
        newEmail: newEmail ?? null,
        expiresAt: new Date(Date.now() + EMAIL_LINK_TTL_MS),
      });
    });
    return token;
  }

  /** Marca o link como usado de forma atômica; devolve o dono ou null (inválido, vencido ou usado). */
  async function consumeEmailToken(kind: EmailTokenKind, token: string) {
    const [row] = await db
      .update(emailTokens)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(emailTokens.tokenHash, hashToken(token)),
          eq(emailTokens.kind, kind),
          isNull(emailTokens.usedAt),
          gt(emailTokens.expiresAt, new Date()),
        ),
      )
      .returning({ userId: emailTokens.userId, newEmail: emailTokens.newEmail });
    return row ?? null;
  }

  async function sendVerification(user: Pick<UserRow, 'id' | 'email' | 'name'>) {
    const token = await issueEmailToken(user.id, 'verify_email');
    const url = `${appUrl}/verify-email?token=${token}`;
    await sendSafely(
      () => mailer.send(verifyEmailMessage(user.email, user.name, url)),
      'confirmação',
    );
  }

  async function createSession(userId: string, familyId: string = randomUUID()): Promise<Session> {
    const refreshToken = generateToken();
    await db.insert(refreshTokens).values({
      userId,
      familyId,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    });
    return { accessToken: await accessTokens.sign(userId), refreshToken, userId };
  }

  /** Aceitou os dois termos da versão vigente (ADR-017)? */
  async function hasCurrentConsents(userId: string) {
    const rows = await db
      .select({ kind: consents.kind })
      .from(consents)
      .where(and(eq(consents.userId, userId), eq(consents.version, TERMS_VERSION)));
    const kinds = new Set(rows.map((row) => row.kind));
    return kinds.has('terms') && kinds.has('health_data');
  }

  const revokeFamily = (familyId: string) =>
    db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)));

  return {
    /**
     * Cria a conta com os aceites versionados e envia a confirmação. Se o e-mail já existe,
     * não faz nada (a resposta é a mesma, para não revelar contas), mas gasta o mesmo tempo.
     */
    async register(input: {
      name: string;
      email: string;
      password: string;
      termsVersion: string;
    }): Promise<void> {
      const passwordHash = await hashPassword(input.password);
      if (await findByEmail(input.email)) return;
      let created: UserRow | undefined;
      try {
        created = await db.transaction(async (tx) => {
          const [user] = await tx
            .insert(users)
            .values({ name: input.name, email: input.email, passwordHash })
            .returning();
          await tx.insert(consents).values([
            { userId: user!.id, kind: 'terms', version: input.termsVersion },
            { userId: user!.id, kind: 'health_data', version: input.termsVersion },
          ]);
          return user;
        });
      } catch (err) {
        // Dois cadastros simultâneos com o mesmo e-mail: o segundo vira "já existe".
        if ((err as { cause?: { code?: string } }).cause?.code === '23505') return;
        throw err;
      }
      await sendVerification(created!);
    },

    async resendVerification(email: string): Promise<void> {
      const user = await findByEmail(email);
      if (user && !user.emailVerifiedAt) await sendVerification(user);
    },

    async verifyEmail(token: string): Promise<boolean> {
      const userId = (await consumeEmailToken('verify_email', token))?.userId;
      if (!userId) return false;
      await db
        .update(users)
        .set({ emailVerifiedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(users.id, userId), isNull(users.emailVerifiedAt)));
      return true;
    },

    async login(email: string, password: string): Promise<LoginResult> {
      const user = await findByEmail(email);
      const ok = user
        ? await verifyPassword(user.passwordHash, password)
        : await simulatePasswordCheck(password);
      if (!user || !ok) return 'invalid';
      if (blockedByVerification(user)) return 'email_not_verified';
      return createSession(user.id);
    },

    /**
     * Entrar com Google (H04). Pelo `sub` do Google; senão, vincula a conta com o mesmo
     * e-mail (o Google já verificou o e-mail); senão, cria a conta sem senha, que ainda
     * precisa dos aceites. Conta já vinculada a outro Google não é tomada.
     */
    async googleSignIn(identity: GoogleIdentity): Promise<GoogleSignInResult> {
      let [user] = await db.select().from(users).where(eq(users.googleSub, identity.sub)).limit(1);
      if (!user) {
        const existing = await findByEmail(identity.email);
        if (existing?.googleSub) return 'conflict';
        if (existing) {
          [user] = await db
            .update(users)
            .set({
              googleSub: identity.sub,
              emailVerifiedAt: existing.emailVerifiedAt ?? new Date(),
              updatedAt: new Date(),
            })
            .where(eq(users.id, existing.id))
            .returning();
        } else {
          try {
            [user] = await db
              .insert(users)
              .values({
                name: identity.name,
                email: identity.email,
                googleSub: identity.sub,
                emailVerifiedAt: new Date(),
              })
              .returning();
          } catch (err) {
            // Duas entradas ao mesmo tempo: a outra criou a conta.
            if ((err as { cause?: { code?: string } }).cause?.code === '23505') return 'conflict';
            throw err;
          }
        }
      }
      const session = await createSession(user!.id);
      return { ...session, needsConsent: !(await hasCurrentConsents(user!.id)) };
    },

    /** Rotação: cada refresh token vale uma vez. Reuso de um token já trocado revoga a família. */
    async refresh(token: string): Promise<RefreshResult> {
      const [current] = await db
        .select()
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, hashToken(token)))
        .limit(1);
      if (!current) return 'invalid';
      if (current.revokedAt) {
        await revokeFamily(current.familyId);
        return 'invalid';
      }
      if (current.expiresAt.getTime() <= Date.now()) return 'invalid';

      const [rotated] = await db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.id, current.id), isNull(refreshTokens.revokedAt)))
        .returning({ id: refreshTokens.id });
      if (!rotated) {
        await revokeFamily(current.familyId);
        return 'invalid';
      }

      const [user] = await db.select().from(users).where(eq(users.id, current.userId)).limit(1);
      if (!user) return 'invalid';
      if (blockedByVerification(user)) {
        await revokeFamily(current.familyId);
        return 'email_not_verified';
      }
      return createSession(user.id, current.familyId);
    },

    /** Encerra a sessão do aparelho (a família do refresh token), só se for da própria pessoa. */
    async logout(userId: string, token: string | undefined): Promise<void> {
      if (!token) return;
      const [current] = await db
        .select({ familyId: refreshTokens.familyId })
        .from(refreshTokens)
        .where(and(eq(refreshTokens.tokenHash, hashToken(token)), eq(refreshTokens.userId, userId)))
        .limit(1);
      if (current) await revokeFamily(current.familyId);
    },

    async forgotPassword(email: string): Promise<void> {
      const user = await findByEmail(email);
      if (!user) return;
      const token = await issueEmailToken(user.id, 'reset_password');
      const url = `${appUrl}/reset?token=${token}`;
      await sendSafely(
        () => mailer.send(resetPasswordMessage(user.email, user.name, url)),
        'nova senha',
      );
    },

    /** Troca a senha pelo link e encerra todas as sessões abertas (H03). */
    async resetPassword(token: string, password: string): Promise<boolean> {
      const userId = (await consumeEmailToken('reset_password', token))?.userId;
      if (!userId) return false;
      const passwordHash = await hashPassword(password);
      await db.transaction(async (tx) => {
        await tx
          .update(users)
          .set({ passwordHash, updatedAt: new Date() })
          .where(eq(users.id, userId));
        await tx
          .update(refreshTokens)
          .set({ revokedAt: new Date() })
          .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
        // Quem troca a senha por suspeita derruba também um pedido de troca de e-mail pendente.
        await tx
          .update(emailTokens)
          .set({ usedAt: new Date() })
          .where(
            and(
              eq(emailTokens.userId, userId),
              eq(emailTokens.kind, 'change_email'),
              isNull(emailTokens.usedAt),
            ),
          );
      });
      return true;
    },

    /**
     * Exclui a conta de vez (H17, ADR-017): confirma a senha, apaga o usuário (o banco apaga
     * em cascata tudo o que é dele) e avisa por e-mail.
     */
    async deleteAccount(
      userId: string,
      confirmation: DeleteConfirmation,
    ): Promise<DeleteAccountResult> {
      const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!user) return 'deleted';
      if ('google' in confirmation) {
        // O novo login no Google precisa ser da mesma conta Google vinculada.
        if (!user.googleSub || confirmation.google.sub !== user.googleSub) return 'google_mismatch';
      } else {
        // Conta só com Google confirma com novo login no Google.
        if (!user.passwordHash) return 'password_required';
        if (!(await verifyPassword(user.passwordHash, confirmation.password))) {
          return 'wrong_password';
        }
      }
      await db.delete(users).where(eq(users.id, userId));
      await sendSafely(() => mailer.send(accountDeletedMessage(user.email, user.name)), 'exclusão');
      return 'deleted';
    },

    /** Dados de acesso (H22): o nome muda direto. */
    async updateName(userId: string, name: string) {
      await db.update(users).set({ name, updatedAt: new Date() }).where(eq(users.id, userId));
    },

    /**
     * Troca a senha (H22, ADR-037): pede a atual; a conta só com Google cria a primeira sem ela.
     * Encerra as outras sessões (a deste aparelho, do `keepToken`, continua) e avisa por e-mail.
     */
    async changePassword(
      userId: string,
      input: { currentPassword?: string; newPassword: string },
      keepToken: string | undefined,
    ): Promise<ChangePasswordResult> {
      const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!user) return 'wrong_password';
      if (user.passwordHash) {
        if (!input.currentPassword) return 'current_required';
        if (!(await verifyPassword(user.passwordHash, input.currentPassword))) {
          return 'wrong_password';
        }
      }
      const passwordHash = await hashPassword(input.newPassword);
      const [current] = keepToken
        ? await db
            .select({ familyId: refreshTokens.familyId })
            .from(refreshTokens)
            .where(
              and(
                eq(refreshTokens.tokenHash, hashToken(keepToken)),
                eq(refreshTokens.userId, userId),
              ),
            )
            .limit(1)
        : [];
      await db.transaction(async (tx) => {
        await tx
          .update(users)
          .set({ passwordHash, updatedAt: new Date() })
          .where(eq(users.id, userId));
        await tx
          .update(refreshTokens)
          .set({ revokedAt: new Date() })
          .where(
            and(
              eq(refreshTokens.userId, userId),
              isNull(refreshTokens.revokedAt),
              current ? ne(refreshTokens.familyId, current.familyId) : undefined,
            ),
          );
        // Quem troca a senha por suspeita derruba também um pedido de troca de e-mail pendente.
        await tx
          .update(emailTokens)
          .set({ usedAt: new Date() })
          .where(
            and(
              eq(emailTokens.userId, userId),
              eq(emailTokens.kind, 'change_email'),
              isNull(emailTokens.usedAt),
            ),
          );
      });
      await sendSafely(() => mailer.send(passwordChangedMessage(user.email, user.name)), 'senha');
      return 'changed';
    },

    /**
     * Pede a troca de e-mail (H22, ADR-037): confere a senha e manda o link para o e-mail novo;
     * o antigo recebe um aviso. Se o e-mail novo já tem conta, responde igual e não manda nada.
     */
    async requestEmailChange(
      userId: string,
      newEmail: string,
      password: string,
    ): Promise<EmailChangeResult> {
      const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!user) return 'wrong_password';
      if (!user.passwordHash) return 'google_account';
      if (!(await verifyPassword(user.passwordHash, password))) return 'wrong_password';
      if (newEmail === user.email.toLowerCase()) return 'same_email';
      if (await findByEmail(newEmail)) return 'sent';
      const token = await issueEmailToken(user.id, 'change_email', newEmail);
      const url = `${appUrl}/confirm-email?token=${token}`;
      await sendSafely(
        () => mailer.send(confirmEmailChangeMessage(newEmail, user.name, url)),
        'troca de e-mail',
      );
      await sendSafely(
        () => mailer.send(emailChangeRequestedMessage(user.email, user.name, newEmail)),
        'aviso de troca de e-mail',
      );
      return 'sent';
    },

    /** Conclui a troca pelo link. Falha se o link venceu ou se o e-mail foi usado nesse meio tempo. */
    async confirmEmailChange(token: string): Promise<boolean> {
      const row = await consumeEmailToken('change_email', token);
      if (!row?.newEmail) return false;
      try {
        await db
          .update(users)
          .set({ email: row.newEmail, emailVerifiedAt: new Date(), updatedAt: new Date() })
          .where(eq(users.id, row.userId));
      } catch (err) {
        if ((err as { cause?: { code?: string } }).cause?.code === '23505') return false;
        throw err;
      }
      return true;
    },

    /** Novo aceite versionado (ADR-017). */
    async acceptConsent(userId: string, kind: ConsentKind, version: string): Promise<void> {
      await db.insert(consents).values({ userId, kind, version });
    },

    async getMe(userId: string) {
      const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!user) return null;
      const accepted = await db
        .select({ kind: consents.kind, version: consents.version, acceptedAt: consents.acceptedAt })
        .from(consents)
        .where(eq(consents.userId, userId))
        .orderBy(sql`${consents.acceptedAt} desc`);
      const [profile] = await db
        .select({ step: profiles.onboardingStep })
        .from(profiles)
        .where(eq(profiles.userId, userId))
        .limit(1);
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerifiedAt !== null,
        hasPassword: user.passwordHash !== null,
        onboardingStep: (profile?.step as OnboardingStep | undefined) ?? 'profile',
        consents: accepted.map((consent) => ({
          ...consent,
          acceptedAt: consent.acceptedAt.toISOString(),
        })),
      };
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
