// Check-ins (H15, H16): peso e medidas cifrados (ADR-016); recalcula as metas automáticas.
import {
  checkInDeltas,
  todayInSaoPaulo,
  type ActivityLevel,
  type CheckInInput,
  type CheckInMetric,
  type CheckInPatch,
  type Measurements,
} from '@olympia/shared';
import { and, asc, eq } from 'drizzle-orm';
import type { Database } from '../../db/client.ts';
import { checkIns, profiles } from '../../db/schema.ts';
import type { createFieldCipher } from '../../lib/security/field-cipher.ts';
import type { ProfileService, ProfileView } from '../profile/service.ts';

type FieldCipher = ReturnType<typeof createFieldCipher>;
type Deltas = Partial<Record<CheckInMetric, number>>;

export interface CheckInView {
  id: string;
  date: string;
  weightKg: number;
  activityLevel: ActivityLevel;
  measurements: Measurements | null;
  isFirst: boolean;
  /** Variação em relação ao check-in anterior e ao primeiro (H16). */
  sincePrevious: Deltas;
  sinceFirst: Deltas;
}

export type CheckInResult =
  | { status: 'ok'; checkIn: CheckInView; profile: ProfileView }
  | { status: 'no_profile' | 'not_found' | 'first' };

export function createCheckInsService({
  database,
  cipher,
  profile,
  today = todayInSaoPaulo,
}: {
  database: Database;
  cipher: FieldCipher;
  profile: ProfileService;
  today?: () => string;
}) {
  const { db } = database;

  const encryptMeasurements = (measurements: Measurements | undefined) =>
    measurements && Object.values(measurements).some((value) => value !== undefined)
      ? cipher.encrypt(JSON.stringify(measurements))
      : null;

  /** Check-ins da pessoa, do mais antigo ao mais recente, com as variações. */
  async function history(userId: string): Promise<CheckInView[]> {
    const rows = await db
      .select()
      .from(checkIns)
      .where(eq(checkIns.userId, userId))
      .orderBy(asc(checkIns.date), asc(checkIns.createdAt), asc(checkIns.id));
    const values = rows.map((row) => ({
      weightKg: Number(cipher.decrypt(row.weightKgEnc)),
      measurements: row.measurementsEnc
        ? (JSON.parse(cipher.decrypt(row.measurementsEnc)) as Measurements)
        : null,
    }));
    return rows.map((row, index) => ({
      id: row.id,
      date: row.date,
      activityLevel: row.activityLevel as ActivityLevel,
      ...values[index]!,
      isFirst: index === 0,
      sincePrevious: checkInDeltas(values[index]!, values[index - 1] ?? null),
      sinceFirst: index === 0 ? {} : checkInDeltas(values[index]!, values[0]!),
    }));
  }

  /**
   * Depois de mudar um check-in: o nível de atividade do mais recente vira o do perfil e
   * as metas automáticas são recalculadas com o peso dele.
   */
  async function settle(userId: string, id: string | null): Promise<CheckInResult> {
    const all = await history(userId);
    const latest = all[all.length - 1]!;
    await db
      .update(profiles)
      .set({ activityLevel: latest.activityLevel, updatedAt: new Date() })
      .where(eq(profiles.userId, userId));
    const view = await profile.refreshTargets(userId);
    const checkIn = all.find((item) => item.id === id) ?? latest;
    return { status: 'ok', checkIn, profile: view };
  }

  async function own(userId: string, id: string) {
    const [row] = await db
      .select()
      .from(checkIns)
      .where(and(eq(checkIns.id, id), eq(checkIns.userId, userId)))
      .limit(1);
    return row;
  }

  return {
    /** Mais recente primeiro, como a tela mostra. */
    list: async (userId: string) => (await history(userId)).reverse(),

    get: async (userId: string, id: string) =>
      (await history(userId)).find((item) => item.id === id) ?? null,

    async create(userId: string, input: CheckInInput): Promise<CheckInResult> {
      const current = await profile.get(userId);
      if (!current) return { status: 'no_profile' };
      const [row] = await db
        .insert(checkIns)
        .values({
          userId,
          date: input.date ?? today(),
          weightKgEnc: cipher.encrypt(String(input.weightKg)),
          measurementsEnc: encryptMeasurements(input.measurements),
          activityLevel: input.activityLevel ?? current.activityLevel,
        })
        .returning({ id: checkIns.id });
      return settle(userId, row!.id);
    },

    async update(userId: string, id: string, patch: CheckInPatch): Promise<CheckInResult> {
      if (!(await own(userId, id))) return { status: 'not_found' };
      await db
        .update(checkIns)
        .set({
          ...(patch.date !== undefined ? { date: patch.date } : {}),
          ...(patch.weightKg !== undefined
            ? { weightKgEnc: cipher.encrypt(String(patch.weightKg)) }
            : {}),
          ...(patch.measurements !== undefined
            ? { measurementsEnc: encryptMeasurements(patch.measurements) }
            : {}),
          ...(patch.activityLevel !== undefined ? { activityLevel: patch.activityLevel } : {}),
        })
        .where(and(eq(checkIns.id, id), eq(checkIns.userId, userId)));
      return settle(userId, id);
    },

    /** O primeiro check-in só pode ser editado (H16). */
    async remove(userId: string, id: string): Promise<CheckInResult> {
      const all = await history(userId);
      const target = all.find((item) => item.id === id);
      if (!target) return { status: 'not_found' };
      if (target.isFirst) return { status: 'first' };
      await db.delete(checkIns).where(and(eq(checkIns.id, id), eq(checkIns.userId, userId)));
      return settle(userId, null);
    },
  };
}

export type CheckInsService = ReturnType<typeof createCheckInsService>;
