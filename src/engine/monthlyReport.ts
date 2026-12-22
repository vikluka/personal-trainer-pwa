import type { Achievement, WorkoutSession } from '../storage/schemas';
import { computeSessionTonnage } from './analytics';
import { formatWeightRu } from './numberParser';

export interface ExerciseDelta {
  exerciseId: string;
  nameRu: string;
  startWeight: number;
  endWeight: number;
  deltaKg: number;
  startReps: number;
  endReps: number;
}

export interface MonthlyReportData {
  monthKey: string; // '2026-12'
  monthTitleRu: string; // 'Декабрь 2026'
  workoutsCount: number;
  totalMinutes: number;
  avgMinutes: number;
  totalSets: number;
  totalTonnageKg: number;
  tonnageComparisonRu: string | null;
  cardioSessions: number;
  cardioMinutes: number;
  cardioDistanceKm: number;
  avgEmojiRating: number | null;
  readinessCounts: { great: number; ok: number; tired: number };
  topImprovements: ExerciseDelta[];
  badgesUnlocked: Achievement[];
  nextMonthFocusRu: string;
}

const MONTH_NAMES = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
];

export function formatMonthTitleRu(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const idx = Number.parseInt(m, 10) - 1;
  return `${MONTH_NAMES[idx] ?? m} ${y}`;
}

export function getAvailableMonths(completedSessions: WorkoutSession[]): string[] {
  const set = new Set<string>();
  for (const s of completedSessions) {
    if (s.status === 'completed') set.add(s.startedAt.slice(0, 7));
  }
  return Array.from(set).sort();
}

function makeTonnageComparison(tonnageKg: number): string | null {
  if (tonnageKg < 500) return null;
  if (tonnageKg < 1500) return '≈ как большой концертный рояль';
  if (tonnageKg < 3000) return '≈ как легковой автомобиль';
  if (tonnageKg < 7000) return '≈ как небольшой внедорожник';
  if (tonnageKg < 15000) return '≈ как взрослый слон';
  return '≈ как городской автобус';
}

export function buildMonthlyReport(params: {
  monthKey: string;
  completedSessions: WorkoutSession[];
  achievements: Achievement[];
  exerciseNames: Record<string, string>;
}): MonthlyReportData {
  const { monthKey, completedSessions, achievements, exerciseNames } = params;
  const inMonth = completedSessions
    .filter((s) => s.status === 'completed' && s.startedAt.startsWith(monthKey))
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));

  let totalMinutes = 0;
  let totalSets = 0;
  let totalTonnageKg = 0;
  let cardioSessions = 0;
  let cardioMinutes = 0;
  let cardioDistanceKm = 0;
  const ratings: number[] = [];
  const readinessCounts = { great: 0, ok: 0, tired: 0 };

  const exSeries = new Map<string, Array<{ weight: number; reps: number }>>();

  for (const s of inMonth) {
    totalMinutes += s.durationMin ?? 60;
    totalTonnageKg += computeSessionTonnage(s);
    if (s.readiness) readinessCounts[s.readiness] += 1;

    for (const ex of s.exercises) {
      const done = ex.sets.filter((st) => st.completed && st.reps > 0);
      totalSets += done.length;
      if (ex.emojiRating !== undefined) ratings.push(ex.emojiRating);
      if (done.length > 0) {
        const bestW = Math.max(...done.map((st) => st.weightKg));
        const bestR = Math.max(...done.filter((st) => st.weightKg === bestW).map((st) => st.reps));
        const arr = exSeries.get(ex.exerciseId) ?? [];
        arr.push({ weight: bestW, reps: bestR });
        exSeries.set(ex.exerciseId, arr);
      }
    }

    if (s.cardio && s.cardio.minutes > 0) {
      cardioSessions += 1;
      cardioMinutes += s.cardio.minutes;
      cardioDistanceKm += s.cardio.distanceKm ?? 0;
    }
  }

  // Сравнение первого и последнего результата в месяце (или с прошлыми месяцами)
  const improvements: ExerciseDelta[] = [];
  for (const [exerciseId, arr] of exSeries.entries()) {
    if (arr.length < 2) continue;
    const first = arr[0];
    const last = arr[arr.length - 1];
    const deltaKg = Math.round((last.weight - first.weight) * 100) / 100;
    if (deltaKg > 0 || (deltaKg === 0 && last.reps > first.reps)) {
      improvements.push({
        exerciseId,
        nameRu: exerciseNames[exerciseId] ?? exerciseId,
        startWeight: first.weight,
        endWeight: last.weight,
        deltaKg,
        startReps: first.reps,
        endReps: last.reps,
      });
    }
  }

  improvements.sort((a, b) => b.deltaKg - a.deltaKg || b.endReps - a.endReps);

  const avgEmojiRating =
    ratings.length > 0 ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null;

  const badgesUnlocked = achievements.filter((a) => a.unlockedAt.startsWith(monthKey));

  let nextMonthFocusRu = 'Продолжить спокойный ритм 2–3 раза в неделю и мягко закреплять технику.';
  if (inMonth.length === 0) {
    nextMonthFocusRu = 'Начать с одной комфортной тренировки, чтобы вернуться в ритм без давления.';
  } else if (avgEmojiRating !== null && avgEmojiRating >= 3.8) {
    nextMonthFocusRu = 'В этом месяце было много тяжёлых подходов — стоит запланировать мягкую разгрузочную неделю.';
  } else if (improvements.length > 0) {
    const top = improvements[0];
    nextMonthFocusRu = `Отличная динамика! Лидер месяца — «${top.nameRu}» (${formatWeightRu(top.startWeight)} → ${formatWeightRu(top.endWeight)} кг). Продолжаем плавную двойную прогрессию.`;
  } else if (inMonth.length >= 8) {
    nextMonthFocusRu = 'Регулярность на отличном уровне — в следующем месяце можно аккуратно прибавить 1–2 повторения или шаг веса.';
  }

  return {
    monthKey,
    monthTitleRu: formatMonthTitleRu(monthKey),
    workoutsCount: inMonth.length,
    totalMinutes: Math.round(totalMinutes),
    avgMinutes: inMonth.length > 0 ? Math.round(totalMinutes / inMonth.length) : 0,
    totalSets,
    totalTonnageKg: Math.round(totalTonnageKg),
    tonnageComparisonRu: makeTonnageComparison(totalTonnageKg),
    cardioSessions,
    cardioMinutes: Math.round(cardioMinutes),
    cardioDistanceKm: Math.round(cardioDistanceKm * 10) / 10,
    avgEmojiRating,
    readinessCounts,
    topImprovements: improvements.slice(0, 3),
    badgesUnlocked,
    nextMonthFocusRu,
  };
}
