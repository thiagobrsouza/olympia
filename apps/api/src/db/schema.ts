// Esquema do banco (Drizzle). As tabelas entram junto com cada funcionalidade (ver .ohana/plano.md §3).
import { sql } from 'drizzle-orm';
import { check, customType, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/** E-mail sem diferenciar maiúsculas (extensão citext, migração 0000). */
const citext = customType<{ data: string }>({ dataType: () => 'citext' });

const id = () => uuid('id').primaryKey().defaultRandom();
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const userId = () =>
  uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' });

export const users = pgTable('users', {
  id: id(),
  email: citext('email').notNull().unique(),
  name: text('name').notNull(),
  /** Nulo se a pessoa só entra com o Google. */
  passwordHash: text('password_hash'),
  /** Identificador do Google (claim "sub"); nulo se sem Google. */
  googleSub: text('google_sub').unique(),
  emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const CONSENT_KINDS = ['terms', 'health_data'] as const;
export type ConsentKind = (typeof CONSENT_KINDS)[number];

/** Aceites explícitos e versionados (ADR-017). */
export const consents = pgTable(
  'consents',
  {
    id: id(),
    userId: userId(),
    kind: text('kind').$type<ConsentKind>().notNull(),
    version: text('version').notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('consents_user_id_idx').on(table.userId),
    check('consents_kind_check', sql`${table.kind} in ('terms', 'health_data')`),
  ],
);

/** Refresh tokens opacos guardados só como hash; a família detecta reuso (ADR-007). */
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: id(),
    userId: userId(),
    familyId: uuid('family_id').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    index('refresh_tokens_user_id_idx').on(table.userId),
    index('refresh_tokens_family_id_idx').on(table.familyId),
  ],
);

export const EMAIL_TOKEN_KINDS = ['verify_email', 'reset_password'] as const;
export type EmailTokenKind = (typeof EMAIL_TOKEN_KINDS)[number];

/** Links de uso único enviados por e-mail (confirmação e nova senha), guardados como hash. */
export const emailTokens = pgTable(
  'email_tokens',
  {
    id: id(),
    userId: userId(),
    kind: text('kind').$type<EmailTokenKind>().notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    index('email_tokens_user_id_idx').on(table.userId),
    check('email_tokens_kind_check', sql`${table.kind} in ('verify_email', 'reset_password')`),
  ],
);
