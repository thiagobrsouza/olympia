import { MEALS, todayInSaoPaulo, WATER_SHORTCUTS_ML, type Meal } from '@olympia/shared';
import { useRouter } from 'expo-router';
import { Apple, Droplet, Dumbbell, Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { messages } from '../../i18n/pt-BR';
import type { Dashboard, FoodLog } from '../../lib/api';
import type { OutboxItem } from '../../lib/offline';
import { newId } from '../../lib/ids';
import { chartColors, colors, minTouchTarget, radius, space } from '../../theme';
import { Button, Card, ErrorState, Loading, Text, useNarrow, useToast, Values } from '../../ui';
import { VerifyEmailBanner } from '../auth/VerifyEmailBanner';
import { CheckInBanner } from '../check-in/CheckInBanner';
import { DateNav } from '../diary/DateNav';
import { useDashboard } from '../diary/useDashboard';
import { PendingRecords } from '../offline/PendingRecords';
import { formatNumber } from '../profile/format';
import { useSession } from '../session/session';

const t = messages.diary;
const int = (value: number) => formatNumber(Math.round(value));

/** Início (H12): o dia em um olhar, com registro rápido de água e alimentos. */
export function HomeScreen() {
  const router = useRouter();
  const [date, setDate] = useState(todayInSaoPaulo);
  const { state, reload, refresh } = useDashboard(date);
  const [menuOpen, setMenuOpen] = useState(false);
  const narrow = useNarrow();
  const { client } = useSession();

  // A fila mudou (enviou, falhou, descartou): atualiza o painel.
  useEffect(() => client.outbox.subscribe(refresh), [client, refresh]);

  const changeDate = (next: string) => {
    setDate(next);
    reload();
  };
  const logFood = (meal?: Meal) =>
    router.push({ pathname: '/log/food', params: { date, ...(meal ? { meal } : {}) } });
  const logWater = () => router.push({ pathname: '/log/water', params: { date } });
  const logWorkout = (id?: string) =>
    router.push({ pathname: '/log/workout', params: { date, ...(id ? { id } : {}) } });

  /** Corrigir um registro recusado: abre a tela de registrar do mesmo tipo (H18). */
  const fix = (item: OutboxItem) => {
    const body = item.body as { meal?: Meal };
    if (item.kind === 'water') logWater();
    else if (item.kind === 'workout') logWorkout();
    else if (item.kind === 'meal') router.push(`/foods/meals/${item.path.split('/')[2]}` as never);
    else logFood(body.meal);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <VerifyEmailBanner />
        <View style={styles.header}>
          <View style={styles.dateNav}>
            <DateNav date={date} onChange={changeDate} />
          </View>
          <Button label={t.add} icon={Plus} iconOnly={narrow} onPress={() => setMenuOpen(true)} />
        </View>
        {state.status === 'loading' && <Loading />}
        {state.status === 'error' && <ErrorState message={t.loadError} onRetry={reload} />}
        <PendingRecords date={date} onFix={fix} />
        {state.status === 'ready' && state.dashboard.checkInDue && (
          <CheckInBanner onPress={() => router.push('/profile/check-in')} />
        )}
        {state.status === 'ready' && (
          <Day
            dashboard={state.dashboard}
            onChanged={refresh}
            onLogFood={logFood}
            onLogWater={logWater}
            onOpenWorkout={logWorkout}
            onOpenLog={(log) =>
              router.push({ pathname: '/log/food', params: { id: log.id, date } })
            }
          />
        )}
      </ScrollView>
      <AddMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        onFood={() => {
          setMenuOpen(false);
          logFood();
        }}
        onWater={() => {
          setMenuOpen(false);
          logWater();
        }}
        onWorkout={() => {
          setMenuOpen(false);
          logWorkout();
        }}
      />
    </SafeAreaView>
  );
}

function Day({
  dashboard,
  onChanged,
  onLogFood,
  onLogWater,
  onOpenLog,
  onOpenWorkout,
}: {
  dashboard: Dashboard;
  onChanged: () => void;
  onLogFood: (meal?: Meal) => void;
  onLogWater: () => void;
  onOpenLog: (log: FoodLog) => void;
  onOpenWorkout: (id: string) => void;
}) {
  const { consumed, targets } = dashboard;
  const empty = MEALS.every((meal) => dashboard.meals[meal].length === 0);
  return (
    <>
      <Card accent="primary">
        <View style={styles.summary}>
          <CaloriesRing consumed={consumed.kcal} target={targets?.kcal ?? null} />
          <View style={styles.balance}>
            <Text variant="label" tone="muted">
              {t.balance}
            </Text>
            {dashboard.balanceKcal === null ? (
              <Text>{t.noTargets}</Text>
            ) : (
              <>
                <Text
                  variant="title"
                  tone={dashboard.balanceKcal < 0 ? 'warning' : 'default'}
                  accessibilityLabel={`${t.balance}: ${balanceText(dashboard.balanceKcal)}`}
                >
                  {balanceText(dashboard.balanceKcal)}
                </Text>
                <Text variant="caption">{t.balanceHint}</Text>
              </>
            )}
          </View>
        </View>
      </Card>
      {targets && (
        <Card title={t.macros} accent="secondary">
          <MacroBar
            name={t.protein}
            value={consumed.proteinG}
            target={targets.proteinG}
            color={chartColors.red}
          />
          <MacroBar
            name={t.carbs}
            value={consumed.carbsG}
            target={targets.carbsG}
            color={chartColors.green}
          />
          <MacroBar
            name={t.fat}
            value={consumed.fatG}
            target={targets.fatG}
            color={chartColors.blend}
          />
        </Card>
      )}
      <WaterCard dashboard={dashboard} onChanged={onChanged} onOther={onLogWater} />
      <Card title={t.mealsTitle} accent="secondary">
        {empty && (
          <View style={styles.emptyDay}>
            <Text variant="bodyStrong">{t.emptyDayTitle}</Text>
            <Text tone="muted">{t.emptyDayDescription}</Text>
          </View>
        )}
        {MEALS.map((meal) => (
          <MealSection
            key={meal}
            meal={meal}
            logs={dashboard.meals[meal]}
            onAdd={() => onLogFood(meal)}
            onOpen={onOpenLog}
          />
        ))}
      </Card>
      <Card title={t.workoutsTitle} accent="primary">
        {dashboard.workouts.length === 0 && <Text tone="muted">{t.noWorkouts}</Text>}
        {dashboard.workouts.map((workout) => {
          const names = workout.exercises.map((exercise) => exercise.name).join(', ');
          return (
            <Pressable
              key={workout.id}
              onPress={() => onOpenWorkout(workout.id)}
              accessibilityRole="button"
              accessibilityLabel={t.workoutLabel(
                names,
                formatNumber(workout.durationMin),
                int(workout.kcalBurned),
              )}
              style={({ pressed }) => [styles.item, pressed && styles.pressed]}
            >
              <Text style={styles.flex} numberOfLines={2}>
                {names}
              </Text>
              <Values
                primary={`${int(workout.kcalBurned)} kcal`}
                secondary={`${formatNumber(workout.durationMin)} min`}
              />
            </Pressable>
          );
        })}
      </Card>
    </>
  );
}

const balanceText = (balance: number) =>
  balance >= 0 ? t.balanceLeft(int(balance)) : t.balanceOver(int(-balance));

const RING_SIZE = 132;
const RING_STROKE = 12;

/** Anel de calorias consumidas × meta. */
function CaloriesRing({ consumed, target }: { consumed: number; target: number | null }) {
  const r = (RING_SIZE - RING_STROKE) / 2;
  const circumference = 2 * Math.PI * r;
  const ratio = target ? Math.min(consumed / target, 1) : 0;
  const over = target !== null && consumed > target;
  const label = target
    ? t.caloriesLabel(int(consumed), int(target))
    : t.caloriesNoTarget(int(consumed));
  return (
    <View
      style={styles.ring}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={target ? { min: 0, max: target, now: Math.round(consumed) } : undefined}
    >
      <Svg width={RING_SIZE} height={RING_SIZE}>
        <Circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={r}
          stroke={colors.primarySoft}
          strokeWidth={RING_STROKE}
          fill="none"
        />
        <Circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={r}
          stroke={over ? colors.warning : colors.primary}
          strokeWidth={RING_STROKE}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - ratio)}
          transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
        />
      </Svg>
      <View style={styles.ringText} pointerEvents="none">
        <Text variant="title">{int(consumed)}</Text>
        <Text variant="caption">{target ? t.ofTarget(int(target)) : t.calories}</Text>
      </View>
    </View>
  );
}

function MacroBar({
  name,
  value,
  target,
  color,
}: {
  name: string;
  value: number;
  target: number;
  color: string;
}) {
  const ratio = target > 0 ? Math.min(value / target, 1) : 0;
  return (
    <View
      style={styles.macro}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t.macroLabel(name, int(value), int(target))}
      accessibilityValue={{ min: 0, max: target, now: Math.round(value) }}
    >
      <View style={styles.macroText}>
        <Text variant="label">{name}</Text>
        <Text variant="caption">{`${int(value)} / ${int(target)} g`}</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

/** Água (H11): atalhos que somam na hora e "Desfazer" logo depois. */
function WaterCard({
  dashboard,
  onChanged,
  onOther,
}: {
  dashboard: Dashboard;
  onChanged: () => void;
  onOther: () => void;
}) {
  const { client } = useSession();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [lastAdded, setLastAdded] = useState<{ id: string; ml: number } | null>(null);
  const { totalMl, targetMl } = dashboard.water;

  async function add(ml: number) {
    setBusy(true);
    try {
      const id = newId();
      const result = await client.putWaterLog(id, { date: dashboard.date, amountMl: ml });
      if (result === 'queued') toast.show(messages.offline.queued);
      else setLastAdded({ id, ml });
      onChanged();
    } catch {
      toast.show(t.saveError, { tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    if (!lastAdded) return;
    setBusy(true);
    try {
      await client.deleteWaterLog(lastAdded.id);
      setLastAdded(null);
      toast.show(t.undone);
      onChanged();
    } catch {
      toast.show(t.saveError, { tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  const ratio = targetMl ? Math.min(totalMl / targetMl, 1) : 0;
  return (
    <Card title={t.water} accent="primary">
      <View
        style={styles.macro}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={
          targetMl ? t.waterLabel(int(totalMl), int(targetMl)) : t.waterTotal(int(totalMl))
        }
      >
        <View style={styles.macroText}>
          <Text variant="bodyStrong">{t.waterTotal(int(totalMl))}</Text>
          {targetMl !== null && <Text variant="caption">{`/ ${int(targetMl)} ml`}</Text>}
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, styles.waterFill, { width: `${ratio * 100}%` }]} />
        </View>
      </View>
      <View style={styles.shortcuts}>
        {WATER_SHORTCUTS_ML.map((ml) => (
          <Pressable
            key={ml}
            onPress={() => add(ml)}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={t.addWaterLabel(ml)}
            style={({ pressed }) => [styles.chip, (pressed || busy) && styles.pressed]}
          >
            <Text variant="label" tone="primary">
              {t.addWater(ml)}
            </Text>
          </Pressable>
        ))}
        <Pressable
          onPress={onOther}
          accessibilityRole="button"
          accessibilityLabel={t.otherAmount}
          style={styles.chip}
        >
          <Text variant="label">{t.otherAmount}</Text>
        </Pressable>
      </View>
      {lastAdded && (
        <View style={styles.undo}>
          <Text>{t.waterAdded(int(lastAdded.ml))}</Text>
          <Button label={t.undo} variant="ghost" onPress={undo} disabled={busy} />
        </View>
      )}
    </Card>
  );
}

function MealSection({
  meal,
  logs,
  onAdd,
  onOpen,
}: {
  meal: Meal;
  logs: FoodLog[];
  onAdd: () => void;
  onOpen: (log: FoodLog) => void;
}) {
  const name = t.meals[meal];
  const kcal = logs.reduce((sum, log) => sum + log.kcal, 0);
  return (
    <View style={styles.meal}>
      <View style={styles.mealHeader}>
        <Text variant="bodyStrong" style={styles.flex}>
          {name}
        </Text>
        {logs.length > 0 && <Text variant="caption" nowrap>{`${int(kcal)} kcal`}</Text>}
        <Pressable
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel={t.addToMeal(name)}
          style={styles.addMeal}
        >
          <Plus size={20} color={colors.primaryStrong} />
        </Pressable>
      </View>
      {logs.map((log) => (
        <Pressable
          key={log.id}
          onPress={() => onOpen(log)}
          accessibilityRole="button"
          accessibilityLabel={t.itemLabel(
            log.foodName,
            formatNumber(log.quantity),
            log.unit,
            int(log.kcal),
          )}
          style={({ pressed }) => [styles.item, pressed && styles.pressed]}
        >
          <Text style={styles.flex} numberOfLines={2}>
            {log.foodName}
          </Text>
          <Values
            primary={`${int(log.kcal)} kcal`}
            secondary={`${formatNumber(log.quantity)} ${log.unit}`}
          />
        </Pressable>
      ))}
    </View>
  );
}

/** Botão "+": escolher o que registrar. */
function AddMenu({
  visible,
  onClose,
  onFood,
  onWater,
  onWorkout,
}: {
  visible: boolean;
  onClose: () => void;
  onFood: () => void;
  onWater: () => void;
  onWorkout: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityLabel={messages.common.close}
      >
        <View style={styles.menu} accessibilityViewIsModal>
          <Text variant="heading">{t.addMenuTitle}</Text>
          <Button label={t.addFood} icon={Apple} variant="secondary" onPress={onFood} fullWidth />
          <Button
            label={t.addWaterOption}
            icon={Droplet}
            variant="secondary"
            onPress={onWater}
            fullWidth
          />
          <Button
            label={t.addWorkoutOption}
            icon={Dumbbell}
            variant="secondary"
            onPress={onWorkout}
            fullWidth
          />
          <Button label={messages.common.cancel} variant="ghost" onPress={onClose} fullWidth />
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: {
    padding: space.md,
    gap: space.md,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dateNav: { flex: 1 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap' },
  balance: { flex: 1, minWidth: 160, gap: space.xs / 2 },
  ring: { width: RING_SIZE, height: RING_SIZE },
  ringText: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  macro: { gap: space.xs / 2 },
  macroText: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  track: {
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.primary },
  waterFill: { backgroundColor: chartColors.green },
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  chip: {
    minHeight: minTouchTarget,
    justifyContent: 'center',
    paddingHorizontal: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.7 },
  undo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  emptyDay: { gap: space.xs / 2, paddingBottom: space.xs },
  meal: {
    gap: space.xs / 2,
    paddingVertical: space.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  mealHeader: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  addMeal: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: minTouchTarget,
    paddingHorizontal: space.xs,
    borderRadius: radius.md,
    backgroundColor: colors.bg,
  },
  flex: { flex: 1 },
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: space.md,
  },
  menu: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 400,
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
});
