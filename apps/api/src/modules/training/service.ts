// Exercícios e treinos (H13, H14). O gasto do treino é calculado ao salvar (ADR-034).
import {
  calculateWorkoutKcal,
  type ExerciseInput,
  type ExercisePatch,
  type ExerciseType,
  type WorkoutInput,
} from '@olympia/shared';
import { and, asc, desc, eq, gte, inArray, lte, type SQL } from 'drizzle-orm';
import type { Database } from '../../db/client.ts';
import { exercises, workoutExercises, workouts, workoutSets } from '../../db/schema.ts';
import type { ProfileService } from '../profile/service.ts';

export interface ExerciseView {
  id: string;
  name: string;
  type: ExerciseType;
  met: number;
}

export interface WorkoutSetView {
  setNumber: number;
  reps: number | null;
  loadKg: number | null;
  durationMin: number | null;
  distanceKm: number | null;
}

export interface WorkoutView {
  id: string;
  date: string;
  durationMin: number;
  kcalBurned: number;
  exercises: {
    exerciseId: string | null;
    name: string;
    type: ExerciseType;
    met: number;
    sets: WorkoutSetView[];
  }[];
}

export interface HistoryEntry {
  workoutId: string;
  date: string;
  sets: WorkoutSetView[];
}

export type PutWorkoutResult =
  | { status: 'created' | 'updated'; value: WorkoutView }
  | { status: 'not_found' }
  | { status: 'exercise_not_found' }
  | { status: 'weight_required' };

const HISTORY_LIMIT = 30;

const toExerciseView = (row: typeof exercises.$inferSelect): ExerciseView => ({
  id: row.id,
  name: row.name,
  type: row.type as ExerciseType,
  met: row.met,
});

const toSetView = (row: typeof workoutSets.$inferSelect): WorkoutSetView => ({
  setNumber: row.setNumber,
  reps: row.reps,
  loadKg: row.loadKg,
  durationMin: row.durationMin,
  distanceKm: row.distanceKm,
});

export function createTrainingService({
  database,
  profile,
}: {
  database: Database;
  profile: ProfileService;
}) {
  const { db } = database;

  /** Treinos com exercícios e séries, em três consultas. */
  async function loadWorkouts(where: SQL): Promise<WorkoutView[]> {
    const rows = await db
      .select()
      .from(workouts)
      .where(where)
      .orderBy(desc(workouts.date), asc(workouts.createdAt), asc(workouts.id));
    if (rows.length === 0) return [];
    const exerciseRows = await db
      .select()
      .from(workoutExercises)
      .where(
        inArray(
          workoutExercises.workoutId,
          rows.map((row) => row.id),
        ),
      )
      .orderBy(asc(workoutExercises.position));
    const setRows = exerciseRows.length
      ? await db
          .select()
          .from(workoutSets)
          .where(
            inArray(
              workoutSets.workoutExerciseId,
              exerciseRows.map((row) => row.id),
            ),
          )
          .orderBy(asc(workoutSets.setNumber))
      : [];
    return rows.map((row) => ({
      id: row.id,
      date: row.date,
      durationMin: row.durationMin,
      kcalBurned: row.kcalBurned,
      exercises: exerciseRows
        .filter((exercise) => exercise.workoutId === row.id)
        .map((exercise) => ({
          exerciseId: exercise.exerciseId,
          name: exercise.exerciseName,
          type: exercise.exerciseType as ExerciseType,
          met: exercise.met,
          sets: setRows.filter((set) => set.workoutExerciseId === exercise.id).map(toSetView),
        })),
    }));
  }

  async function ownExercise(userId: string, id: string) {
    const [row] = await db
      .select()
      .from(exercises)
      .where(and(eq(exercises.id, id), eq(exercises.userId, userId)))
      .limit(1);
    return row;
  }

  return {
    async listExercises(userId: string): Promise<ExerciseView[]> {
      const rows = await db
        .select()
        .from(exercises)
        .where(eq(exercises.userId, userId))
        .orderBy(asc(exercises.name), asc(exercises.id));
      return rows.map(toExerciseView);
    },

    async getExercise(userId: string, id: string): Promise<ExerciseView | null> {
      const row = await ownExercise(userId, id);
      return row ? toExerciseView(row) : null;
    },

    async createExercise(userId: string, input: ExerciseInput): Promise<ExerciseView> {
      const [row] = await db
        .insert(exercises)
        .values({ userId, ...input })
        .returning();
      return toExerciseView(row!);
    },

    async updateExercise(
      userId: string,
      id: string,
      patch: ExercisePatch,
    ): Promise<ExerciseView | null> {
      const [row] = await db
        .update(exercises)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(exercises.id, id), eq(exercises.userId, userId)))
        .returning();
      return row ? toExerciseView(row) : null;
    },

    /** Exclui o exercício; treinos já registrados guardam nome e MET (H13). */
    async removeExercise(userId: string, id: string): Promise<boolean> {
      const deleted = await db
        .delete(exercises)
        .where(and(eq(exercises.id, id), eq(exercises.userId, userId)))
        .returning({ id: exercises.id });
      return deleted.length > 0;
    },

    /** Cargas e repetições por data (H14), dos treinos mais recentes. */
    async history(userId: string, id: string): Promise<HistoryEntry[] | null> {
      if (!(await ownExercise(userId, id))) return null;
      const rows = await db
        .select({
          workoutExerciseId: workoutExercises.id,
          workoutId: workouts.id,
          date: workouts.date,
        })
        .from(workoutExercises)
        .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
        .where(and(eq(workoutExercises.exerciseId, id), eq(workouts.userId, userId)))
        .orderBy(desc(workouts.date), desc(workouts.createdAt))
        .limit(HISTORY_LIMIT);
      if (rows.length === 0) return [];
      const sets = await db
        .select()
        .from(workoutSets)
        .where(
          inArray(
            workoutSets.workoutExerciseId,
            rows.map((row) => row.workoutExerciseId),
          ),
        )
        .orderBy(asc(workoutSets.setNumber));
      return rows.map((row) => ({
        workoutId: row.workoutId,
        date: row.date,
        sets: sets.filter((set) => set.workoutExerciseId === row.workoutExerciseId).map(toSetView),
      }));
    },

    listWorkouts: (userId: string, from: string, to: string) =>
      loadWorkouts(
        and(eq(workouts.userId, userId), gte(workouts.date, from), lte(workouts.date, to))!,
      ),

    async getWorkout(userId: string, id: string): Promise<WorkoutView | null> {
      const [workout] = await loadWorkouts(and(eq(workouts.id, id), eq(workouts.userId, userId))!);
      return workout ?? null;
    },

    /**
     * Cria ou substitui um treino pelo ID do app (idempotente). O gasto usa o peso atual
     * (último check-in) e a média dos MET dos exercícios.
     */
    async putWorkout(userId: string, id: string, input: WorkoutInput): Promise<PutWorkoutResult> {
      const [current] = await db
        .select({ userId: workouts.userId })
        .from(workouts)
        .where(eq(workouts.id, id))
        .limit(1);
      if (current && current.userId !== userId) return { status: 'not_found' };

      const ids = [...new Set(input.exercises.map((exercise) => exercise.exerciseId))];
      const owned = await db
        .select()
        .from(exercises)
        .where(and(inArray(exercises.id, ids), eq(exercises.userId, userId)));
      const byId = new Map(owned.map((row) => [row.id, row]));
      if (byId.size !== ids.length) return { status: 'exercise_not_found' };

      const weightKg = (await profile.get(userId))?.weightKg;
      if (!weightKg) return { status: 'weight_required' };
      const chosen = input.exercises.map((item) => byId.get(item.exerciseId)!);
      const kcalBurned = calculateWorkoutKcal({
        weightKg,
        durationMin: input.durationMin,
        mets: chosen.map((exercise) => exercise.met),
      });

      await db.transaction(async (tx) => {
        const values = { date: input.date, durationMin: input.durationMin, kcalBurned };
        if (current) {
          await tx
            .update(workouts)
            .set({ ...values, updatedAt: new Date() })
            .where(and(eq(workouts.id, id), eq(workouts.userId, userId)));
          // Séries saem em cascata junto com os exercícios do treino.
          await tx.delete(workoutExercises).where(eq(workoutExercises.workoutId, id));
        } else {
          await tx.insert(workouts).values({ id, userId, ...values });
        }
        const inserted = await tx
          .insert(workoutExercises)
          .values(
            chosen.map((exercise, position) => ({
              workoutId: id,
              exerciseId: exercise.id,
              exerciseName: exercise.name,
              exerciseType: exercise.type,
              met: exercise.met,
              position,
            })),
          )
          .returning({ id: workoutExercises.id, position: workoutExercises.position });
        const sets = inserted.flatMap((row) =>
          input.exercises[row.position]!.sets.map((set, index) => ({
            workoutExerciseId: row.id,
            setNumber: index + 1,
            reps: set.reps ?? null,
            loadKg: set.loadKg ?? null,
            durationMin: set.durationMin ?? null,
            distanceKm: set.distanceKm ?? null,
          })),
        );
        if (sets.length > 0) await tx.insert(workoutSets).values(sets);
      });
      const value = (await this.getWorkout(userId, id))!;
      return { status: current ? 'updated' : 'created', value };
    },

    async removeWorkout(userId: string, id: string): Promise<boolean> {
      const deleted = await db
        .delete(workouts)
        .where(and(eq(workouts.id, id), eq(workouts.userId, userId)))
        .returning({ id: workouts.id });
      return deleted.length > 0;
    },

    /** Treinos de um dia, para o painel (H12). */
    dayWorkouts: (userId: string, date: string) =>
      loadWorkouts(and(eq(workouts.userId, userId), eq(workouts.date, date))!),
  };
}

export type TrainingService = ReturnType<typeof createTrainingService>;
