import type { WorkoutSession } from '../storage/schemas';
import { formatWeightRu } from './numberParser';

/**
 * Расчётный одноповторный максимум (формула Эпли) для диапазона 1..15 повторений.
 * Выше 15 повторений не экстраполируем, чтобы не искажать данные.
 */
export function estimate1RM(weightKg: number, reps: number): number | null {
  if (weightKg <= 0 || reps <= 0 || reps > 15) return null;
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

/**
 * Общий тоннаж тренировки (сумма weightKg * reps). Упражнения с 0 кг (собств. вес) не включаются.
 */
export function computeSessionTonnage(session: WorkoutSession): number {
  let total = 0;
  for (const ex of session.exercises) {
    for (const set of ex.sets) {
      if (set.completed && set.weightKg > 0 && set.reps > 0) {
        total += set.weightKg * set.reps;
      }
    }
  }
  return Math.round(total * 10) / 10;
}

/**
 * Вычисляет 1–3 тёплые конкретные «мини-победы» сразу после завершения тренировки.
 */
export function computeWorkoutHighlights(
  current: WorkoutSession,
  previousCompleted: WorkoutSession[],
  exerciseNames: Record<string, string> = {}
): string[] {
  const wins: string[] = [];
  const totalCompletedAfter = previousCompleted.length + 1;

  if (totalCompletedAfter === 1) {
    wins.push('Первый шаг сделан! Самая важная тренировка — первая.');
  } else if ([5, 10, 25, 50, 100].includes(totalCompletedAfter)) {
    wins.push(`Юбилейная тренировка №${totalCompletedAfter}! Отличный ритм.`);
  }

  if (current.sessionMode === 'soft_return') {
    wins.push('Снова в деле! Возвращение после паузы — уже победа.');
  }

  // Сравнение каждого упражнения с прошлой историей
  for (const ex of current.exercises) {
    const doneSets = ex.sets.filter((s) => s.completed && s.reps > 0);
    if (doneSets.length === 0) continue;

    const bestWeight = Math.max(...doneSets.map((s) => s.weightKg));
    const bestRepsAtBestWeight = Math.max(
      ...doneSets.filter((s) => s.weightKg === bestWeight).map((s) => s.reps)
    );
    const label = exerciseNames[ex.exerciseId] ?? 'упражнение';

    const prevLogs = previousCompleted.flatMap((s) =>
      s.exercises
        .filter((e) => e.exerciseId === ex.exerciseId)
        .map((e) => ({
          sets: e.sets.filter((st) => st.completed && st.reps > 0),
          rating: e.emojiRating,
        }))
    ).filter((p) => p.sets.length > 0);

    if (prevLogs.length === 0) continue;

    const prevMaxWeight = Math.max(...prevLogs.flatMap((p) => p.sets.map((s) => s.weightKg)));
    if (bestWeight > prevMaxWeight) {
      wins.push(
        `Новый рабочий вес в «${label}»: ${formatWeightRu(prevMaxWeight)} → ${formatWeightRu(bestWeight)} кг!`
      );
      continue;
    }

    const prevRepsAtSame = prevLogs
      .flatMap((p) => p.sets)
      .filter((s) => s.weightKg === bestWeight)
      .map((s) => s.reps);
    if (prevRepsAtSame.length > 0 && bestRepsAtBestWeight > Math.max(...prevRepsAtSame)) {
      wins.push(
        `Больше повторений в «${label}»: ${bestRepsAtBestWeight} с весом ${formatWeightRu(bestWeight)} кг.`
      );
      continue;
    }

    const lastPrev = prevLogs[prevLogs.length - 1];
    if (
      ex.emojiRating !== undefined &&
      lastPrev.rating !== undefined &&
      ex.emojiRating < lastPrev.rating
    ) {
      wins.push(`«${label}» далось легче, чем в прошлый раз!`);
    }
  }

  // Прогресс кардио
  if (current.cardio && current.cardio.minutes > 0) {
    const prevCardio = previousCompleted
      .map((s) => s.cardio)
      .filter((c): c is NonNullable<WorkoutSession['cardio']> => c !== undefined && c.minutes > 0);
    if (prevCardio.length > 0) {
      const prevMaxMin = Math.max(...prevCardio.map((c) => c.minutes));
      if (current.cardio.minutes > prevMaxMin) {
        wins.push(`Новый личный рекорд кардио: ${current.cardio.minutes} мин!`);
      }
    }
  }

  if (wins.length === 0) {
    wins.push('Тренировка в копилке — ещё один шаг к привычке.');
  }

  return wins.slice(0, 3);
}
