import type { WorkoutSession } from '../storage/schemas';
import { formatWeightRu } from './numberParser';

export interface ProgressionInput {
  repRange: [number, number];
  defaultStepKg: number;
  machineWeightStepKg?: number;
  sessionMode: WorkoutSession['sessionMode'];
  softReturnReductionPct?: number;
  /** История прошлых завершённых сессий этого упражнения (от новых к старым) */
  history: Array<{
    sessionMode: WorkoutSession['sessionMode'];
    sets: Array<{ weightKg: number; reps: number; completed: boolean }>;
    emojiRating?: 1 | 2 | 3 | 4 | 5;
  }>;
}

export type ProgressionAction =
  | 'first_time'
  | 'increase_weight'
  | 'increase_reps'
  | 'hold'
  | 'deload_10pct'
  | 'bodyweight_upgrade'
  | 'soft_mode_hold';

export interface ProgressionRecommendation {
  action: ProgressionAction;
  suggestedWeightKg: number | null;
  suggestedReps: number;
  messageRu: string;
}

function roundToStepUp(value: number, step: number): number {
  if (step <= 0) return Math.round(value * 10) / 10;
  return Math.round(Math.ceil(value / step - 1e-9) * step * 100) / 100;
}

function roundToStepDown(value: number, step: number): number {
  if (step <= 0) return Math.max(0, Math.round(value * 10) / 10);
  return Math.max(0, Math.round(Math.floor(value / step + 1e-9) * step * 100) / 100);
}

/**
 * Прозрачный движок двойной прогрессии с учётом режима дня, шага стека и истории.
 */
export function recommendNextLoad(input: ProgressionInput): ProgressionRecommendation {
  const [minReps, maxReps] = input.repRange;
  const step = input.machineWeightStepKg ?? input.defaultStepKg;

  // Берём только обычные завершённые тренировки с выполненными подходами
  const normalHistory = input.history
    .filter((h) => h.sessionMode === 'normal')
    .map((h) => ({
      ...h,
      doneSets: h.sets.filter((s) => s.completed && s.reps > 0),
    }))
    .filter((h) => h.doneSets.length > 0);

  if (normalHistory.length === 0) {
    return {
      action: 'first_time',
      suggestedWeightKg: null,
      suggestedReps: minReps,
      messageRu: `Первый раз: начни с минимального или комфортного веса на пробу (${minReps}–${maxReps} повторений).`,
    };
  }

  const last = normalHistory[0];
  const lastWeight = Math.max(...last.doneSets.map((s) => s.weightKg));
  const minDoneReps = Math.min(...last.doneSets.map((s) => s.reps));
  const maxDoneReps = Math.max(...last.doneSets.map((s) => s.reps));
  const rating = last.emojiRating ?? 3;

  // Особые мягкие режимы дня (усталость, делоад, возврат после паузы)
  if (input.sessionMode === 'soft_return') {
    const pct = input.softReturnReductionPct ?? 0.1;
    const reduced = lastWeight === 0 ? 0 : roundToStepDown(lastWeight * (1 - pct), step);
    const finalWeight = lastWeight > 0 && reduced === lastWeight ? Math.max(0, lastWeight - step) : reduced;
    return {
      action: 'soft_mode_hold',
      suggestedWeightKg: finalWeight,
      suggestedReps: minReps,
      messageRu:
        lastWeight === 0
          ? `Мягкий возврат: спокойно сделай ${minReps} повторений в 2 подходах.`
          : `Мягкий возврат: снизим вес до ${formatWeightRu(finalWeight)} кг и втянемся без перегрузки.`,
    };
  }

  if (input.sessionMode === 'deload') {
    const deloadWeight = lastWeight === 0 ? 0 : roundToStepDown(lastWeight * 0.9, step);
    return {
      action: 'soft_mode_hold',
      suggestedWeightKg: deloadWeight,
      suggestedReps: minReps,
      messageRu:
        lastWeight === 0
          ? `Разгрузочная неделя: меньше подходов, спокойный темп.`
          : `Разгрузочная неделя: ${formatWeightRu(deloadWeight)} кг, меньше подходов для восстановления.`,
    };
  }

  if (input.sessionMode === 'easy_readiness') {
    return {
      action: 'soft_mode_hold',
      suggestedWeightKg: lastWeight,
      suggestedReps: Math.min(minDoneReps, maxReps),
      messageRu: `Щадящий режим: сегодня держим ${formatWeightRu(lastWeight)} кг без повышения.`,
    };
  }

  // Собственный вес (0 кг)
  if (lastWeight === 0) {
    if (minDoneReps >= maxReps + 5 && rating <= 2) {
      return {
        action: 'bodyweight_upgrade',
        suggestedWeightKg: 0,
        suggestedReps: minReps,
        messageRu: 'Стало совсем легко — можно выбрать более сложный вариант упражнения из замен.',
      };
    }
    if (minDoneReps < maxReps && rating <= 3) {
      return {
        action: 'increase_reps',
        suggestedWeightKg: 0,
        suggestedReps: Math.min(maxReps, minDoneReps + 1),
        messageRu: `Попробуй добавить 1 повторение (цель: ${Math.min(maxReps, minDoneReps + 1)}).`,
      };
    }
    return {
      action: 'hold',
      suggestedWeightKg: 0,
      suggestedReps: Math.max(minReps, minDoneReps),
      messageRu: 'Закрепи текущий результат с чистой техникой.',
    };
  }

  // 3 тренировки подряд ниже minReps ИЛИ оценка 5 («Очень тяжело») -> откат −10%
  const consecutiveBelowMin = normalHistory
    .slice(0, 3)
    .filter((h) => Math.min(...h.doneSets.map((s) => s.reps)) < minReps).length;

  if (rating === 5 || (normalHistory.length >= 3 && consecutiveBelowMin === 3)) {
    const rawTarget = lastWeight * 0.9;
    let newWeight = roundToStepDown(rawTarget, step);
    if (newWeight >= lastWeight) {
      newWeight = Math.max(0, lastWeight - step);
    }
    return {
      action: 'deload_10pct',
      suggestedWeightKg: newWeight,
      suggestedReps: minReps,
      messageRu: `Сделаем шаг назад (−10%): ${formatWeightRu(newWeight)} кг × ${minReps}, чтобы спокойно укрепить технику.`,
    };
  }

  // Оценка 4 («Тяжело») -> консолидация без повышения
  if (rating === 4) {
    return {
      action: 'hold',
      suggestedWeightKg: lastWeight,
      suggestedReps: Math.max(minReps, minDoneReps),
      messageRu: `В прошлый раз было тяжело — повторим ${formatWeightRu(lastWeight)} кг, чтобы адаптироваться.`,
    };
  }

  const allHitMax = last.doneSets.every((s) => s.reps >= maxReps);

  // Все подходы закрыты на верхнюю границу диапазона
  if (allHitMax && rating <= 2) {
    const increased = roundToStepUp(lastWeight + step, step);
    return {
      action: 'increase_weight',
      suggestedWeightKg: increased,
      suggestedReps: minReps,
      messageRu: `Было легко — попробуй ${formatWeightRu(increased)} кг на ${minReps} повторений.`,
    };
  }

  if (allHitMax && rating === 3) {
    const prev = normalHistory[1];
    const prevAlsoHitMax =
      prev !== undefined && prev.doneSets.every((s) => s.reps >= maxReps);
    if (prevAlsoHitMax) {
      const increased = roundToStepUp(lastWeight + step, step);
      return {
        action: 'increase_weight',
        suggestedWeightKg: increased,
        suggestedReps: minReps,
        messageRu: `Цель закрыта 2 раза подряд — пробуем ${formatWeightRu(increased)} кг × ${minReps}!`,
      };
    }
    return {
      action: 'hold',
      suggestedWeightKg: lastWeight,
      suggestedReps: maxReps,
      messageRu: `Цель ${maxReps} закрыта! Закрепим ${formatWeightRu(lastWeight)} кг ещё раз перед прибавкой.`,
    };
  }

  // Двойная прогрессия внутри диапазона [min, max]: добавляем +1 повторение
  const nextReps = Math.min(maxReps, Math.max(minReps, minDoneReps + 1));
  if (rating <= 3 && (minDoneReps < maxReps || maxDoneReps < maxReps)) {
    return {
      action: 'increase_reps',
      suggestedWeightKg: lastWeight,
      suggestedReps: nextReps,
      messageRu: `Отлично! Держим ${formatWeightRu(lastWeight)} кг и пробуем дойти до ${nextReps} повторений.`,
    };
  }

  return {
    action: 'hold',
    suggestedWeightKg: lastWeight,
    suggestedReps: Math.max(minReps, minDoneReps),
    messageRu: `Повторим ${formatWeightRu(lastWeight)} кг × ${Math.max(minReps, minDoneReps)}.`,
  };
}
