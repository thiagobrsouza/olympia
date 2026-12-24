// Esquema do banco (Drizzle). As tabelas entram junto com cada funcionalidade (ver .ohana/plano.md §3).
import { sql } from 'drizzle-orm';
import {
  check,
  customType,
  date,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/** Dado de saúde cifrado na aplicação (AES-256-GCM, ADR-016). */
const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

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

export const EMAIL_TOKEN_KINDS = ['verify_email', 'reset_password', 'change_email'] as const;
export type EmailTokenKind = (typeof EMAIL_TOKEN_KINDS)[number];

/** Links de uso único enviados por e-mail (confirmação, nova senha, troca de e-mail), como hash. */
export const emailTokens = pgTable(
  'email_tokens',
  {
    id: id(),
    userId: userId(),
    kind: text('kind').$type<EmailTokenKind>().notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    /** Troca de e-mail (H22): o e-mail novo, que só vale depois de confirmado pelo link. */
    newEmail: citext('new_email'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    index('email_tokens_user_id_idx').on(table.userId),
    check(
      'email_tokens_kind_check',
      sql`${table.kind} in ('verify_email', 'reset_password', 'change_email')`,
    ),
  ],
);

export const ACTIVITY_LEVEL_SQL = `('sedentary', 'light', 'moderate', 'intense', 'very_active')`;

/**
 * Perfil (H05, H06). Criado no passo 1 do onboarding. Sexo e nascimento são cifrados;
 * o peso fica nos check-ins. Metas em modo `auto` são recalculadas a cada mudança.
 */
export const profiles = pgTable(
  'profiles',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    sexEnc: bytea('sex_enc').notNull(),
    birthDateEnc: bytea('birth_date_enc').notNull(),
    heightCm: integer('height_cm').notNull(),
    activityLevel: text('activity_level').notNull(),
    goal: text('goal'),
    onboardingStep: text('onboarding_step').notNull(),
    targetsMode: text('targets_mode').notNull().default('auto'),
    targetKcal: integer('target_kcal'),
    targetProteinG: integer('target_protein_g'),
    targetCarbsG: integer('target_carbs_g'),
    targetFatG: integer('target_fat_g'),
    targetWaterMl: integer('target_water_ml'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('profiles_activity_level_check', sql.raw(`activity_level in ${ACTIVITY_LEVEL_SQL}`)),
    check('profiles_goal_check', sql`${table.goal} in ('lose', 'maintain', 'gain', 'recomp')`),
    check(
      'profiles_onboarding_step_check',
      sql`${table.onboardingStep} in ('goal', 'targets', 'done')`,
    ),
    check('profiles_targets_mode_check', sql`${table.targetsMode} in ('auto', 'manual')`),
  ],
);

/** Check-ins (H15, H16): peso e medidas cifrados; o primeiro nasce no onboarding. */
export const checkIns = pgTable(
  'check_ins',
  {
    id: id(),
    userId: userId(),
    date: date('date', { mode: 'string' }).notNull(),
    weightKgEnc: bytea('weight_kg_enc').notNull(),
    measurementsEnc: bytea('measurements_enc'),
    activityLevel: text('activity_level').notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index('check_ins_user_id_date_idx').on(table.userId, table.date),
    check('check_ins_activity_level_check', sql.raw(`activity_level in ${ACTIVITY_LEVEL_SQL}`)),
  ],
);

/** Valor nutricional por 100 g/ml, devolvido como número (o driver lê numeric como texto). */
const nutrient = (name: string) => numeric(name, { precision: 8, scale: 2, mode: 'number' });

/**
 * Alimentos (H07, H08). Oficiais da TACO (owner nulo, somente leitura, entram por migração
 * de dados) ou próprios de uma pessoa. `search_name` é o nome sem acento e minúsculo.
 */
export const foods = pgTable(
  'foods',
  {
    id: id(),
    ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    searchName: text('search_name').notNull(),
    category: text('category'),
    source: text('source').notNull(),
    sourceCode: text('source_code'),
    unit: text('unit').notNull().default('g'),
    servingSize: nutrient('serving_size').notNull().default(100),
    kcal100: nutrient('kcal_100').notNull(),
    protein100: nutrient('protein_100').notNull(),
    carbs100: nutrient('carbs_100').notNull(),
    fat100: nutrient('fat_100').notNull(),
    fiber100: nutrient('fiber_100'),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('foods_owner_id_idx').on(table.ownerId),
    index('foods_category_idx').on(table.category),
    index('foods_search_name_trgm_idx').using('gin', sql`${table.searchName} gin_trgm_ops`),
    uniqueIndex('foods_taco_code_unique')
      .on(table.sourceCode)
      .where(sql`${table.source} = 'taco'`),
    check('foods_source_check', sql`${table.source} in ('taco', 'user')`),
    check('foods_owner_source_check', sql`(${table.source} = 'taco') = (${table.ownerId} is null)`),
    check(
      'foods_category_check',
      sql`${table.category} in ('fruits', 'tubers_grains', 'prepared_carbs', 'proteins_eggs', 'dairy')`,
    ),
    check('foods_unit_check', sql`${table.unit} in ('g', 'ml')`),
    check(
      'foods_nutrients_check',
      sql`${table.servingSize} > 0 and ${table.kcal100} >= 0 and ${table.protein100} >= 0 and ${table.carbs100} >= 0 and ${table.fat100} >= 0 and (${table.fiber100} is null or ${table.fiber100} >= 0)`,
    ),
  ],
);

const MEALS_SQL = sql.raw(`('breakfast', 'lunch', 'snack', 'dinner', 'supper')`);
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();
/** Referência a alimento que some se ele for excluído (a cópia do nome fica). */
const foodRef = () => uuid('food_id').references(() => foods.id, { onDelete: 'set null' });

/**
 * Consumo (H09). O ID vem do app (PUT idempotente, fila offline H18). Nome, unidade e
 * nutrientes são cópia do momento do registro: editar ou excluir o alimento não muda o passado.
 */
export const foodLogs = pgTable(
  'food_logs',
  {
    id: uuid('id').primaryKey(),
    userId: userId(),
    date: date('date', { mode: 'string' }).notNull(),
    meal: text('meal').notNull(),
    foodId: foodRef(),
    foodName: text('food_name').notNull(),
    unit: text('unit').notNull(),
    quantity: nutrient('quantity').notNull(),
    kcal: nutrient('kcal').notNull(),
    proteinG: nutrient('protein_g').notNull(),
    carbsG: nutrient('carbs_g').notNull(),
    fatG: nutrient('fat_g').notNull(),
    fiberG: nutrient('fiber_g'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('food_logs_user_id_date_idx').on(table.userId, table.date),
    index('food_logs_food_id_idx').on(table.foodId),
    check('food_logs_meal_check', sql`${table.meal} in ${MEALS_SQL}`),
    check('food_logs_unit_check', sql`${table.unit} in ('g', 'ml')`),
    check('food_logs_quantity_check', sql`${table.quantity} > 0 and ${table.quantity} <= 5000`),
    check(
      'food_logs_nutrients_check',
      sql`${table.kcal} >= 0 and ${table.proteinG} >= 0 and ${table.carbsG} >= 0 and ${table.fatG} >= 0 and (${table.fiberG} is null or ${table.fiberG} >= 0)`,
    ),
  ],
);

/** Água (H11). ID vem do app. */
export const waterLogs = pgTable(
  'water_logs',
  {
    id: uuid('id').primaryKey(),
    userId: userId(),
    date: date('date', { mode: 'string' }).notNull(),
    amountMl: integer('amount_ml').notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index('water_logs_user_id_date_idx').on(table.userId, table.date),
    check('water_logs_amount_check', sql`${table.amountMl} > 0 and ${table.amountMl} <= 5000`),
  ],
);

/** Refeições e lanches padrão (H10). */
export const mealTemplates = pgTable(
  'meal_templates',
  {
    id: id(),
    userId: userId(),
    name: text('name').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('meal_templates_user_id_idx').on(table.userId)],
);

/** Itens da refeição padrão. Alimento excluído → food_id nulo ("alimento removido"). */
export const mealTemplateItems = pgTable(
  'meal_template_items',
  {
    id: id(),
    mealTemplateId: uuid('meal_template_id')
      .notNull()
      .references(() => mealTemplates.id, { onDelete: 'cascade' }),
    foodId: foodRef(),
    foodName: text('food_name').notNull(),
    quantity: nutrient('quantity').notNull(),
    position: integer('position').notNull(),
  },
  (table) => [
    index('meal_template_items_template_idx').on(table.mealTemplateId, table.position),
    index('meal_template_items_food_id_idx').on(table.foodId),
    check(
      'meal_template_items_quantity_check',
      sql`${table.quantity} > 0 and ${table.quantity} <= 5000`,
    ),
  ],
);

const EXERCISE_TYPES_SQL = sql.raw(`('strength', 'cardio', 'other')`);
const met = (name: string) => numeric(name, { precision: 4, scale: 1, mode: 'number' });

/** Meus exercícios (H13). MET do Compendium, editável (1–20). */
export const exercises = pgTable(
  'exercises',
  {
    id: id(),
    userId: userId(),
    name: text('name').notNull(),
    type: text('type').notNull(),
    met: met('met').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('exercises_user_id_idx').on(table.userId),
    check('exercises_type_check', sql`${table.type} in ${EXERCISE_TYPES_SQL}`),
    check('exercises_met_check', sql`${table.met} >= 1 and ${table.met} <= 20`),
  ],
);

/** Treinos (H14). ID vem do app; o gasto é calculado e guardado ao salvar. */
export const workouts = pgTable(
  'workouts',
  {
    id: uuid('id').primaryKey(),
    userId: userId(),
    date: date('date', { mode: 'string' }).notNull(),
    durationMin: integer('duration_min').notNull(),
    kcalBurned: nutrient('kcal_burned').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('workouts_user_id_date_idx').on(table.userId, table.date),
    check(
      'workouts_duration_check',
      sql`${table.durationMin} >= 1 and ${table.durationMin} <= 600`,
    ),
    check('workouts_kcal_check', sql`${table.kcalBurned} >= 0`),
  ],
);

/** Exercícios do treino: nome, tipo e MET copiados (editar o exercício não muda o passado). */
export const workoutExercises = pgTable(
  'workout_exercises',
  {
    id: id(),
    workoutId: uuid('workout_id')
      .notNull()
      .references(() => workouts.id, { onDelete: 'cascade' }),
    exerciseId: uuid('exercise_id').references(() => exercises.id, { onDelete: 'set null' }),
    exerciseName: text('exercise_name').notNull(),
    exerciseType: text('exercise_type').notNull(),
    met: met('met').notNull(),
    position: integer('position').notNull(),
  },
  (table) => [
    index('workout_exercises_workout_idx').on(table.workoutId, table.position),
    index('workout_exercises_exercise_idx').on(table.exerciseId),
    check('workout_exercises_type_check', sql`${table.exerciseType} in ${EXERCISE_TYPES_SQL}`),
  ],
);

/** Séries: repetições e carga ou duração e distância. */
export const workoutSets = pgTable(
  'workout_sets',
  {
    id: id(),
    workoutExerciseId: uuid('workout_exercise_id')
      .notNull()
      .references(() => workoutExercises.id, { onDelete: 'cascade' }),
    setNumber: integer('set_number').notNull(),
    reps: integer('reps'),
    loadKg: nutrient('load_kg'),
    durationMin: nutrient('duration_min'),
    distanceKm: nutrient('distance_km'),
  },
  (table) => [
    index('workout_sets_exercise_idx').on(table.workoutExerciseId, table.setNumber),
    check(
      'workout_sets_values_check',
      sql`(${table.reps} is null or ${table.reps} >= 0) and (${table.loadKg} is null or ${table.loadKg} >= 0) and (${table.durationMin} is null or ${table.durationMin} >= 0) and (${table.distanceKm} is null or ${table.distanceKm} >= 0)`,
    ),
  ],
);
