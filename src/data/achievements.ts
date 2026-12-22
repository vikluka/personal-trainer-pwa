import type { WorkoutSession } from '../storage/schemas';

export interface BadgeDefinition {
  id: string;
  titleRu: string;
  conditionRu: string;
  icon: 'star' | 'flame' | 'calendar' | 'award' | 'trophy' | 'month' | 'crown' | 'up' | 'bolt' | 'heart' | 'return' | 'shield' | 'medal' | 'compass' | 'mountain';
  accent: 'gold' | 'sky' | 'success';
}

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  { id: 'first_step', titleRu: 'Первый шаг', conditionRu: '1 завершённая тренировка', icon: 'star', accent: 'gold' },
  { id: 'three_done', titleRu: 'Уверенный старт', conditionRu: '3 тренировки всего', icon: 'flame', accent: 'gold' },
  { id: 'week_in_rhythm', titleRu: 'Неделя в ритме', conditionRu: '2+ тренировки за одну неделю', icon: 'calendar', accent: 'sky' },
  { id: 'five_total', titleRu: 'Пятёрка', conditionRu: '5 тренировок всего', icon: 'award', accent: 'gold' },
  { id: 'ten_total', titleRu: 'Десятка', conditionRu: '10 тренировок всего', icon: 'trophy', accent: 'gold' },
  { id: 'steady_month', titleRu: 'Уверенный месяц', conditionRu: '8+ тренировок за календарный месяц', icon: 'month', accent: 'success' },
  { id: 'great_month', titleRu: 'Отличный месяц', conditionRu: '12+ тренировок за календарный месяц', icon: 'crown', accent: 'gold' },
  { id: 'first_weight_up', titleRu: 'Первая прибавка', conditionRu: 'Первое повышение рабочего веса', icon: 'up', accent: 'success' },
  { id: 'five_exercise_wins', titleRu: 'Пять побед', conditionRu: 'Рост веса или повторений в 5 упражнениях', icon: 'bolt', accent: 'gold' },
  { id: 'cardio_step', titleRu: 'Кардио-шаг', conditionRu: '60+ суммарных минут кардио', icon: 'heart', accent: 'sky' },
  { id: 'back_in_game', titleRu: 'Снова в деле', conditionRu: 'Возвращение после паузы 11+ дней', icon: 'return', accent: 'success' },
  { id: 'twenty_five', titleRu: 'Четверть сотни', conditionRu: '25 тренировок всего', icon: 'shield', accent: 'gold' },
  { id: 'fifty', titleRu: 'Полсотни', conditionRu: '50 тренировок всего', icon: 'medal', accent: 'gold' },
  { id: 'three_months', titleRu: 'Три месяца пути', conditionRu: 'Тренировки в 3 разных месяцах', icon: 'compass', accent: 'sky' },
  { id: 'six_months', titleRu: 'Полгода пути', conditionRu: 'Тренировки в 6 разных месяцах', icon: 'mountain', accent: 'gold' },
];

export interface EarnedBadgeCandidate {
  badgeId: string;
  unlockedAt: string;
  workoutId?: string;
  description: string;
}

function getIsoWeekKey(dateIso: string): string {
  const d = new Date(dateIso);
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function getMonthKey(dateIso: string): string {
  return dateIso.slice(0, 7);
}

/**
 * Вычисляет все заработанные накопительные значки по истории завершённых тренировок.
 * Значки НЕ сгорают при пропусках и возвращаются строго по 1 экземпляру на badgeId.
 */
export function evaluateEarnedBadges(completedSessions: WorkoutSession[]): EarnedBadgeCandidate[] {
  const sorted = [...completedSessions]
    .filter((s) => s.status === 'completed')
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));

  if (sorted.length === 0) return [];

  const earned = new Map<string, EarnedBadgeCandidate>();
  const unlock = (badgeId: string, session: WorkoutSession, description: string) => {
    if (!earned.has(badgeId)) {
      earned.set(badgeId, {
        badgeId,
        unlockedAt: session.finishedAt ?? session.startedAt,
        workoutId: session.id,
        description,
      });
    }
  };

  const weekCounts = new Map<string, number>();
  const monthCounts = new Map<string, number>();
  const uniqueMonths = new Set<string>();
  const exBestWeight = new Map<string, number>();
  const exBestReps = new Map<string, number>();
  const improvedExercises = new Set<string>();
  let totalCardioMinutes = 0;

  sorted.forEach((s, idx) => {
    const count = idx + 1;
    const wKey = getIsoWeekKey(s.startedAt);
    const mKey = getMonthKey(s.startedAt);

    weekCounts.set(wKey, (weekCounts.get(wKey) ?? 0) + 1);
    monthCounts.set(mKey, (monthCounts.get(mKey) ?? 0) + 1);
    uniqueMonths.add(mKey);

    if (count >= 1) unlock('first_step', s, 'Первая завершённая тренировка');
    if (count >= 3) unlock('three_done', s, '3 тренировки в копилке');
    if (count >= 5) unlock('five_total', s, '5 тренировок всего');
    if (count >= 10) unlock('ten_total', s, '10 тренировок всего');
    if (count >= 25) unlock('twenty_five', s, '25 тренировок всего');
    if (count >= 50) unlock('fifty', s, '50 тренировок всего');

    if ((weekCounts.get(wKey) ?? 0) >= 2) {
      unlock('week_in_rhythm', s, '2+ тренировки за одну неделю');
    }
    if ((monthCounts.get(mKey) ?? 0) >= 8) {
      unlock('steady_month', s, '8+ тренировок за календарный месяц');
    }
    if ((monthCounts.get(mKey) ?? 0) >= 12) {
      unlock('great_month', s, '12+ тренировок за календарный месяц');
    }
    if (uniqueMonths.size >= 3) {
      unlock('three_months', s, 'Регулярные тренировки в 3 разных месяцах');
    }
    if (uniqueMonths.size >= 6) {
      unlock('six_months', s, 'Регулярные тренировки в 6 разных месяцах');
    }

    if (s.sessionMode === 'soft_return') {
      unlock('back_in_game', s, 'Снова в деле после паузы');
    } else if (idx > 0) {
      const prevTs = Date.parse(sorted[idx - 1].finishedAt ?? sorted[idx - 1].startedAt);
      const currTs = Date.parse(s.startedAt);
      if ((currTs - prevTs) / 86400000 >= 11) {
        unlock('back_in_game', s, 'Снова в деле после паузы');
      }
    }

    for (const ex of s.exercises) {
      const done = ex.sets.filter((st) => st.completed && st.reps > 0);
      if (done.length === 0) continue;
      const maxW = Math.max(...done.map((st) => st.weightKg));
      const maxR = Math.max(...done.map((st) => st.reps));
      const prevW = exBestWeight.get(ex.exerciseId);
      const prevR = exBestReps.get(ex.exerciseId);

      if (prevW !== undefined && maxW > prevW) {
        unlock('first_weight_up', s, 'Первое повышение рабочего веса');
        improvedExercises.add(ex.exerciseId);
      } else if (prevR !== undefined && maxR > prevR && maxW >= (prevW ?? 0)) {
        improvedExercises.add(ex.exerciseId);
      }

      if (prevW === undefined || maxW > prevW) exBestWeight.set(ex.exerciseId, maxW);
      if (prevR === undefined || maxR > prevR) exBestReps.set(ex.exerciseId, maxR);
    }

    if (improvedExercises.size >= 5) {
      unlock('five_exercise_wins', s, 'Рост в 5 разных упражнениях');
    }

    if (s.cardio && s.cardio.minutes > 0) {
      totalCardioMinutes += s.cardio.minutes;
      if (totalCardioMinutes >= 60) {
        unlock('cardio_step', s, '60+ суммарных минут кардио');
      }
    }
  });

  return BADGE_DEFINITIONS.map((b) => earned.get(b.id)).filter(
    (x): x is EarnedBadgeCandidate => x !== undefined
  );
}
