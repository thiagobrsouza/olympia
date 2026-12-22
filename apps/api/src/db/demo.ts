// Dados de exemplo para demonstração (H19). Só em desenvolvimento: `run db:seed` / `run setup`.
// Tudo passa pelos serviços da API, com as mesmas regras, cálculos e criptografia do uso real.
import { randomUUID } from 'node:crypto';
import {
  EXERCISE_SUGGESTIONS,
  shiftDate,
  TERMS_VERSION,
  todayInSaoPaulo,
  type Meal,
} from '@olympia/shared';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { createCheckInsService } from '../modules/check-ins/service.ts';
import { createDiaryService } from '../modules/diary/service.ts';
import { createFoodsService } from '../modules/foods/service.ts';
import { createMealTemplatesService } from '../modules/meal-templates/service.ts';
import { createProfileService } from '../modules/profile/service.ts';
import { createTrainingService } from '../modules/training/service.ts';
import type { FieldCipher } from '../lib/security/field-cipher.ts';
import { hashPassword } from '../lib/security/password.ts';
import type { Database } from './client.ts';
import { consents, foods, users } from './schema.ts';

/** Dias de diário: 35 (o primeiro check-in fica no começo, o segundo 5 dias atrás). */
export const DEMO_DAYS = 35;

export interface DemoCredentials {
  email: string;
  password: string;
}

interface Options {
  database: Database;
  cipher: FieldCipher;
  credentials: DemoCredentials;
  /** "production" recusa: dado de exemplo nunca entra em produção (H19). */
  env: string;
  today?: string;
}

/** Sequência pseudoaleatória fixa: a conta demo sai igual a cada `run db:seed`. */
function sequence(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

const TACO = {
  bread: 'Pão, trigo, francês',
  egg: 'Ovo, de galinha, inteiro, cozido/10minutos',
  banana: 'Banana, prata, crua',
  apple: 'Maçã, Fuji, com casca, crua',
  papaya: 'Mamão, Papaia, cru',
  rice: 'Arroz, tipo 1, cozido',
  brownRice: 'Arroz, integral, cozido',
  beans: 'Feijão, carioca, cozido',
  chicken: 'Frango, peito, sem pele, grelhado',
  beef: 'Carne, bovina, patinho, sem gordura, grelhado',
  sweetPotato: 'Batata, doce, cozida',
  cassava: 'Mandioca, cozida',
  lentils: 'Lentilha, cozida',
} as const;

/**
 * Cria (ou recria) a conta de demonstração com 35 dias de registros: 2 check-ins,
 * alimentos próprios, refeição padrão, exercícios, treinos, diário e água.
 */
export async function seedDemo({
  database,
  cipher,
  credentials,
  env,
  today = todayInSaoPaulo(),
}: Options) {
  if (env === 'production') {
    throw new Error('Dados de exemplo nunca entram em produção (H19).');
  }
  const { db } = database;
  const email = credentials.email.trim().toLowerCase();
  const day = (offset: number) => shiftDate(today, offset);
  const firstDay = day(-(DEMO_DAYS - 1));
  const random = sequence(2026);
  const pick = (min: number, max: number, step = 10) =>
    Math.round((min + random() * (max - min)) / step) * step;

  // Recria do zero: as datas acompanham o dia de hoje.
  await db.delete(users).where(eq(users.email, email));
  const [user] = await db
    .insert(users)
    .values({
      name: 'Conta Demo',
      email,
      passwordHash: await hashPassword(credentials.password),
      emailVerifiedAt: new Date(),
    })
    .returning({ id: users.id });
  const userId = user!.id;
  await db.insert(consents).values([
    { userId, kind: 'terms', version: TERMS_VERSION },
    { userId, kind: 'health_data', version: TERMS_VERSION },
  ]);

  // Onboarding no primeiro dia: o primeiro check-in fica com essa data.
  const onboarding = createProfileService({ database, cipher, today: () => firstDay });
  await onboarding.save(userId, {
    sex: 'female',
    birthDate: '1994-05-10',
    heightCm: 165,
    activityLevel: 'moderate',
    weightKg: 68.4,
    measurements: { waistCm: 80, hipCm: 102, armCm: 29 },
    goal: 'lose',
  });
  await onboarding.useAutoTargets(userId);

  const profile = createProfileService({ database, cipher, today: () => today });
  const checkIns = createCheckInsService({ database, cipher, profile, today: () => today });
  const training = createTrainingService({ database, profile });
  const diary = createDiaryService({ database, profile, training });
  const foodsService = createFoodsService({ database });
  const mealTemplates = createMealTemplatesService({ database, diary });

  const official = await db
    .select({ id: foods.id, name: foods.name })
    .from(foods)
    .where(and(isNull(foods.ownerId), inArray(foods.name, Object.values(TACO))));
  const food = Object.fromEntries(
    Object.entries(TACO).map(([key, name]) => {
      const found = official.find((row) => row.name === name);
      if (!found) throw new Error(`Alimento da TACO não encontrado: ${name}. Rode run db:migrate.`);
      return [key, found.id];
    }),
  ) as Record<keyof typeof TACO, string>;

  // Alimentos próprios (H08).
  const granola = await foodsService.create(userId, {
    name: 'Granola caseira',
    unit: 'g',
    servingSize: 40,
    kcal100: 420,
    protein100: 10,
    carbs100: 60,
    fat100: 15,
    fiber100: 7,
  });
  const yogurt = await foodsService.create(userId, {
    name: 'Iogurte natural (rótulo)',
    unit: 'g',
    servingSize: 170,
    kcal100: 62,
    protein100: 4.1,
    carbs100: 5.8,
    fat100: 2.4,
    fiber100: 0,
  });
  if (granola === 'macro_mismatch' || yogurt === 'macro_mismatch') {
    throw new Error('Alimento de exemplo com macros incoerentes.');
  }

  // Refeição padrão (H10).
  const breakfast = await mealTemplates.create(userId, {
    name: 'Café da manhã de sempre',
    items: [
      { foodId: food.bread, quantity: 50 },
      { foodId: food.egg, quantity: 50 },
      { foodId: food.banana, quantity: 90 },
    ],
  });

  if (breakfast === 'food_not_found') throw new Error('Refeição de exemplo sem alimento.');

  // Exercícios (H13): dois das sugestões e um próprio.
  const suggestion = (name: string) => EXERCISE_SUGGESTIONS.find((item) => item.name === name)!;
  const weights = suggestion('Musculação (vários exercícios, 8 a 15 repetições)');
  const run = suggestion('Corrida a cerca de 8 km/h');
  const gym = await training.createExercise(userId, {
    name: 'Musculação',
    type: weights.type,
    met: weights.met,
  });
  const squat = await training.createExercise(userId, {
    name: 'Agachamento livre',
    type: 'strength',
    met: 5,
  });
  const running = await training.createExercise(userId, {
    name: 'Corrida leve',
    type: run.type,
    met: run.met,
  });

  const log = (date: string, meal: Meal, foodId: string, quantity: number) =>
    diary.putFoodLog(userId, randomUUID(), { date, meal, foodId, quantity });

  for (let offset = -(DEMO_DAYS - 1); offset <= 0; offset++) {
    const date = day(offset);
    const weekday = (offset + DEMO_DAYS * 7) % 7;

    // Café: a refeição padrão em dias alternados; nos outros, iogurte com granola e fruta.
    if (offset % 2 === 0) {
      await mealTemplates.log(userId, breakfast.id, {
        date,
        meal: 'breakfast',
        ids: breakfast.items.map(() => randomUUID()),
      });
    } else {
      await log(date, 'breakfast', yogurt.id, 170);
      await log(date, 'breakfast', granola.id, pick(30, 50, 5));
      await log(date, 'breakfast', food.papaya, pick(120, 200));
    }

    await log(date, 'lunch', random() < 0.3 ? food.brownRice : food.rice, pick(100, 180));
    await log(date, 'lunch', random() < 0.2 ? food.lentils : food.beans, pick(80, 140));
    await log(date, 'lunch', random() < 0.6 ? food.chicken : food.beef, pick(100, 160));

    if (random() < 0.8) {
      await log(date, 'snack', random() < 0.5 ? food.apple : food.banana, pick(100, 160));
    }

    await log(date, 'dinner', random() < 0.5 ? food.sweetPotato : food.cassava, pick(100, 180));
    await log(date, 'dinner', food.chicken, pick(90, 140));

    const glasses = 6 + Math.floor(random() * 5);
    for (let glass = 0; glass < glasses; glass++) {
      await diary.putWaterLog(userId, randomUUID(), { date, amountMl: 250 });
    }

    // Musculação 3x por semana, corrida 1x, com carga subindo aos poucos.
    if (weekday === 1 || weekday === 3 || weekday === 5) {
      const load = 40 + Math.floor((offset + DEMO_DAYS) / 7) * 2.5;
      await training.putWorkout(userId, randomUUID(), {
        date,
        durationMin: pick(45, 70, 5),
        exercises: [
          { exerciseId: squat.id, sets: [1, 2, 3].map(() => ({ reps: 10, loadKg: load })) },
          { exerciseId: gym.id, sets: [] },
        ],
      });
    } else if (weekday === 6) {
      await training.putWorkout(userId, randomUUID(), {
        date,
        durationMin: pick(25, 40, 5),
        exercises: [
          { exerciseId: running.id, sets: [{ durationMin: 30, distanceKm: pick(3.5, 5, 0.5) }] },
        ],
      });
    }
  }

  // Segundo check-in, 5 dias atrás (H16): metas recalculadas pelo novo peso.
  await checkIns.create(userId, {
    date: day(-5),
    weightKg: 66.9,
    activityLevel: 'moderate',
    measurements: { waistCm: 77.5, hipCm: 100, armCm: 29.5 },
  });

  return { userId, email, days: DEMO_DAYS };
}
