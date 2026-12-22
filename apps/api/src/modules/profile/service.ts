// Perfil, objetivo e metas (H05, H06). Contratos em .ohana/plano.md §4.
// Sexo, nascimento, peso e medidas ficam cifrados (AES-256-GCM, ADR-016).
import {
  ageOn,
  calculateBmr,
  calculateTargets,
  isCheckInDue,
  todayInSaoPaulo,
  type ActivityLevel,
  type BiologicalSex,
  type DailyTargets,
  type Goal,
  type Measurements,
  type OnboardingStep,
  type ProfileInput,
  type TargetsInput,
} from '@olympia/shared';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { Database } from '../../db/client.ts';
import { checkIns, profiles } from '../../db/schema.ts';
import type { createFieldCipher } from '../../lib/security/field-cipher.ts';

type FieldCipher = ReturnType<typeof createFieldCipher>;

interface Deps {
  database: Database;
  cipher: FieldCipher;
  /** Data de hoje (AAAA-MM-DD); trocável nos testes. */
  today?: () => string;
}

export interface ProfileView {
  sex: BiologicalSex;
  birthDate: string;
  heightCm: number;
  activityLevel: ActivityLevel;
  goal: Goal | null;
  weightKg: number;
  onboardingStep: OnboardingStep;
  targetsMode: 'auto' | 'manual';
  targets: DailyTargets | null;
  bmr: number;
  lastCheckInDate: string;
  checkInDue: boolean;
}

export type SaveProfileResult = ProfileView | 'weight_required' | 'weight_by_check_in';
export type SetTargetsResult = ProfileView | 'not_found' | 'goal_required' | 'below_bmr';

/** Próximo passo do onboarding; nunca volta atrás. */
const advance = (current: OnboardingStep, to: OnboardingStep): OnboardingStep => {
  const order: OnboardingStep[] = ['profile', 'goal', 'targets', 'done'];
  return order.indexOf(to) > order.indexOf(current) ? to : current;
};

export function createProfileService({ database, cipher, today = todayInSaoPaulo }: Deps) {
  const { db } = database;

  const encryptMeasurements = (measurements: Measurements | undefined) =>
    measurements && Object.values(measurements).some((value) => value !== undefined)
      ? cipher.encrypt(JSON.stringify(measurements))
      : null;

  async function load(userId: string) {
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1);
    if (!profile) return null;
    const [latest] = await db
      .select()
      .from(checkIns)
      .where(eq(checkIns.userId, userId))
      .orderBy(desc(checkIns.date), desc(checkIns.createdAt))
      .limit(1);
    // Todo perfil nasce com o primeiro check-in, na mesma transação.
    return { profile, latest: latest! };
  }

  function toView({ profile, latest }: NonNullable<Awaited<ReturnType<typeof load>>>): ProfileView {
    const sex = cipher.decrypt(profile.sexEnc) as BiologicalSex;
    const birthDate = cipher.decrypt(profile.birthDateEnc);
    const weightKg = Number(cipher.decrypt(latest.weightKgEnc));
    const bmr = calculateBmr({
      sex,
      ageYears: ageOn(birthDate, today()),
      heightCm: profile.heightCm,
      weightKg,
    });
    const targets =
      profile.targetKcal === null
        ? null
        : {
            kcal: profile.targetKcal,
            proteinG: profile.targetProteinG!,
            carbsG: profile.targetCarbsG!,
            fatG: profile.targetFatG!,
            waterMl: profile.targetWaterMl!,
          };
    return {
      sex,
      birthDate,
      heightCm: profile.heightCm,
      activityLevel: profile.activityLevel as ActivityLevel,
      goal: profile.goal as Goal | null,
      weightKg,
      onboardingStep: profile.onboardingStep as OnboardingStep,
      targetsMode: profile.targetsMode as 'auto' | 'manual',
      targets,
      bmr,
      lastCheckInDate: latest.date,
      checkInDue: isCheckInDue(latest.date, today()),
    };
  }

  /** Metas automáticas a partir do perfil atual (só com objetivo escolhido). */
  function autoTargets(view: ProfileView): DailyTargets | null {
    if (!view.goal) return null;
    const { kcal, proteinG, carbsG, fatG, waterMl } = calculateTargets({
      sex: view.sex,
      ageYears: ageOn(view.birthDate, today()),
      heightCm: view.heightCm,
      weightKg: view.weightKg,
      activityLevel: view.activityLevel,
      goal: view.goal,
    });
    return { kcal, proteinG, carbsG, fatG, waterMl };
  }

  const targetColumns = (targets: DailyTargets | null) => ({
    targetKcal: targets?.kcal ?? null,
    targetProteinG: targets?.proteinG ?? null,
    targetCarbsG: targets?.carbsG ?? null,
    targetFatG: targets?.fatG ?? null,
    targetWaterMl: targets?.waterMl ?? null,
  });

  /** Recalcula as metas se estiverem no modo automático. */
  async function refreshAutoTargets(userId: string): Promise<ProfileView> {
    const view = toView((await load(userId))!);
    if (view.targetsMode !== 'auto') return view;
    const targets = autoTargets(view);
    await db
      .update(profiles)
      .set({ ...targetColumns(targets), updatedAt: new Date() })
      .where(eq(profiles.userId, userId));
    return { ...view, targets };
  }

  return {
    /** Recalcula as metas automáticas depois de um check-in (H16). */
    refreshTargets: refreshAutoTargets,

    async onboardingStep(userId: string): Promise<OnboardingStep> {
      const [row] = await db
        .select({ step: profiles.onboardingStep })
        .from(profiles)
        .where(eq(profiles.userId, userId))
        .limit(1);
      return (row?.step as OnboardingStep | undefined) ?? 'profile';
    },

    async get(userId: string): Promise<ProfileView | null> {
      const loaded = await load(userId);
      return loaded && toView(loaded);
    },

    /** Passo 1 (e 2, com objetivo) do onboarding e edição em Perfil > Meus dados (H05). */
    async save(userId: string, input: ProfileInput): Promise<SaveProfileResult> {
      const existing = await load(userId);
      const fields = {
        sexEnc: cipher.encrypt(input.sex),
        birthDateEnc: cipher.encrypt(input.birthDate),
        heightCm: input.heightCm,
        activityLevel: input.activityLevel,
        updatedAt: new Date(),
      };

      if (!existing) {
        if (input.weightKg === undefined) return 'weight_required';
        await db.transaction(async (tx) => {
          await tx.insert(profiles).values({
            userId,
            ...fields,
            goal: input.goal ?? null,
            onboardingStep: input.goal ? 'targets' : 'goal',
          });
          // O primeiro preenchimento vira o primeiro check-in (H05/H16).
          await tx.insert(checkIns).values({
            userId,
            date: today(),
            weightKgEnc: cipher.encrypt(String(input.weightKg)),
            measurementsEnc: encryptMeasurements(input.measurements),
            activityLevel: input.activityLevel,
          });
        });
        return refreshAutoTargets(userId);
      }

      const step = existing.profile.onboardingStep as OnboardingStep;
      const changesCheckIn = input.weightKg !== undefined || input.measurements !== undefined;
      // Depois do onboarding, peso e medidas mudam só por check-in (H16).
      if (changesCheckIn && step === 'done') return 'weight_by_check_in';

      await db.transaction(async (tx) => {
        await tx
          .update(profiles)
          .set({
            ...fields,
            goal: input.goal ?? existing.profile.goal,
            onboardingStep: input.goal ? advance(step, 'targets') : step,
          })
          .where(eq(profiles.userId, userId));
        if (changesCheckIn) {
          // Ainda no onboarding: corrige o primeiro check-in.
          const [first] = await tx
            .select({ id: checkIns.id })
            .from(checkIns)
            .where(eq(checkIns.userId, userId))
            .orderBy(asc(checkIns.date), asc(checkIns.createdAt))
            .limit(1);
          await tx
            .update(checkIns)
            .set({
              ...(input.weightKg !== undefined
                ? { weightKgEnc: cipher.encrypt(String(input.weightKg)) }
                : {}),
              ...(input.measurements !== undefined
                ? { measurementsEnc: encryptMeasurements(input.measurements) }
                : {}),
              activityLevel: input.activityLevel,
            })
            .where(and(eq(checkIns.id, first!.id), eq(checkIns.userId, userId)));
        }
      });
      return refreshAutoTargets(userId);
    },

    /** Metas fixadas manualmente (H06); abaixo da TMB só com confirmação. */
    async setTargets(userId: string, input: TargetsInput): Promise<SetTargetsResult> {
      const loaded = await load(userId);
      if (!loaded) return 'not_found';
      const view = toView(loaded);
      if (!view.goal) return 'goal_required';
      if (input.kcal < view.bmr && !input.confirmBelowBmr) return 'below_bmr';
      const targets = {
        kcal: input.kcal,
        proteinG: input.proteinG,
        carbsG: input.carbsG,
        fatG: input.fatG,
        waterMl: input.waterMl,
      };
      const onboardingStep = advance(view.onboardingStep, 'done');
      await db
        .update(profiles)
        .set({
          ...targetColumns(targets),
          targetsMode: 'manual',
          onboardingStep,
          updatedAt: new Date(),
        })
        .where(eq(profiles.userId, userId));
      return { ...view, targets, targetsMode: 'manual', onboardingStep };
    },

    /** Volta ao cálculo automático (H06) e conclui o onboarding. */
    async useAutoTargets(userId: string): Promise<SetTargetsResult> {
      const loaded = await load(userId);
      if (!loaded) return 'not_found';
      const view = toView(loaded);
      if (!view.goal) return 'goal_required';
      const targets = autoTargets(view);
      const onboardingStep = advance(view.onboardingStep, 'done');
      await db
        .update(profiles)
        .set({
          ...targetColumns(targets),
          targetsMode: 'auto',
          onboardingStep,
          updatedAt: new Date(),
        })
        .where(eq(profiles.userId, userId));
      return { ...view, targets, targetsMode: 'auto', onboardingStep };
    },
  };
}

export type ProfileService = ReturnType<typeof createProfileService>;
