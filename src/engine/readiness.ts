import type { TrainingProgram, WorkoutSession } from '../storage/schemas';

export type ReadinessChoice = 'great' | 'ok' | 'tired';

export interface SoftReturnInfo {
  active: boolean;
  daysSinceLast: number | null;
  reductionPct: number;
  sessionsNeeded: number;
  messageRu?: string;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Определяет мягкий возврат после паузы в тренировках.
 * ≤10 дней: обычно; 11–20 дней: 1 тренировка (−10%); 21+ дней: 2 тренировки (−15%).
 */
export function detectSoftReturn(
  completedSessions: WorkoutSession[],
  nowIso: string
): SoftReturnInfo {
  if (completedSessions.length === 0) {
    return { active: false, daysSinceLast: null, reductionPct: 0, sessionsNeeded: 0 };
  }

  const sorted = [...completedSessions]
    .filter((s) => s.status === 'completed')
    .sort((a, b) => Date.parse(b.finishedAt ?? b.startedAt) - Date.parse(a.finishedAt ?? a.startedAt));

  if (sorted.length === 0) {
    return { active: false, daysSinceLast: null, reductionPct: 0, sessionsNeeded: 0 };
  }

  const last = sorted[0];
  const lastTs = Date.parse(last.finishedAt ?? last.startedAt);
  const nowTs = Date.parse(nowIso);
  const daysSince = Math.max(0, Math.floor((nowTs - lastTs) / MS_PER_DAY));

  // Если последняя тренировка уже была мягким возвратом после длинной паузы (21+ дней),
  // делаем ещё одну мягкую, если предыдущая пауза была >= 21 дня.
  if (daysSince <= 10 && last.sessionMode === 'soft_return' && sorted.length >= 2) {
    const prevTs = Date.parse(sorted[1].finishedAt ?? sorted[1].startedAt);
    const prevGapDays = Math.floor((lastTs - prevTs) / MS_PER_DAY);
    if (prevGapDays >= 21) {
      return {
        active: true,
        daysSinceLast: daysSince,
        reductionPct: 0.1,
        sessionsNeeded: 1,
        messageRu: 'Вторая спокойная тренировка после долгой паузы — закрепляем комфорт.',
      };
    }
  }

  if (daysSince >= 21) {
    return {
      active: true,
      daysSinceLast: daysSince,
      reductionPct: 0.15,
      sessionsNeeded: 2,
      messageRu: 'С возвращением! После долгой паузы первые 2 тренировки проведём мягко.',
    };
  }

  if (daysSince >= 11) {
    return {
      active: true,
      daysSinceLast: daysSince,
      reductionPct: 0.1,
      sessionsNeeded: 1,
      messageRu: 'С возвращением! Сегодня втянемся спокойно — по 2 подхода без гонки за весом.',
    };
  }

  return { active: false, daysSinceLast: daysSince, reductionPct: 0, sessionsNeeded: 0 };
}

/**
 * Определяет, попала ли текущая тренировка на плановую разгрузочную неделю.
 */
export function isPlannedDeloadWeek(
  program: TrainingProgram,
  completedInProgramCount: number,
  frequencyPerWeek: 2 | 3
): boolean {
  if (!program.deloadWeek) return false;
  const currentWeek = Math.floor(completedInProgramCount / frequencyPerWeek) + 1;
  return currentWeek === program.deloadWeek;
}

/**
 * Реактивный делоад: последние 14 дней (>=4 тренировок), средняя сложность >= 3.8
 * И более половины ответов о самочувствии = 'tired'.
 */
export function shouldSuggestReactiveDeload(
  completedSessions: WorkoutSession[],
  nowIso: string
): boolean {
  const nowTs = Date.parse(nowIso);
  const twoWeeksAgo = nowTs - 14 * MS_PER_DAY;
  const recent = completedSessions.filter(
    (s) => s.status === 'completed' && Date.parse(s.startedAt) >= twoWeeksAgo
  );

  if (recent.length < 4) return false;

  const ratings = recent.flatMap((s) =>
    s.exercises.map((e) => e.emojiRating).filter((r): r is 1 | 2 | 3 | 4 | 5 => r !== undefined)
  );
  if (ratings.length === 0) return false;

  const avgRating = ratings.reduce((sum, r) => sum + r, 0) / ratings.length;
  const answeredReadiness = recent.filter((s) => s.readiness !== undefined);
  if (answeredReadiness.length === 0) return false;

  const tiredCount = answeredReadiness.filter((s) => s.readiness === 'tired').length;
  const tiredRatio = tiredCount / answeredReadiness.length;

  return avgRating >= 3.8 && tiredRatio > 0.5;
}

/**
 * Выбирает итоговый режим текущей тренировки с учётом приоритетов:
 * мягкий возврат > делоад > усталость сегодня > обычный.
 */
export function resolveSessionMode(params: {
  readiness?: ReadinessChoice;
  softReturnActive: boolean;
  plannedDeload: boolean;
  acceptReactiveDeload?: boolean;
}): WorkoutSession['sessionMode'] {
  if (params.softReturnActive) return 'soft_return';
  if (params.plannedDeload || params.acceptReactiveDeload) return 'deload';
  if (params.readiness === 'tired') return 'easy_readiness';
  return 'normal';
}

/**
 * Корректирует целевое число подходов под режим тренировки.
 */
export function adjustSetsForMode(targetSets: number, mode: WorkoutSession['sessionMode']): number {
  if (mode === 'soft_return') return Math.min(2, targetSets);
  if (mode === 'deload') return Math.max(1, Math.round(targetSets * 0.55));
  if (mode === 'easy_readiness') return targetSets >= 3 ? targetSets - 1 : targetSets;
  return targetSets;
}
