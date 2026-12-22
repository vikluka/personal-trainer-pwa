import type { WorkoutSession } from '../storage/schemas';

type CardioLog = NonNullable<WorkoutSession['cardio']>;

export interface CardioSuggestion {
  minutes: number;
  speedKmh?: number;
  inclinePct?: number;
  level?: number;
  action: 'increase' | 'hold' | 'ease' | 'first_time';
  messageRu: string;
}

const MAX_MINUTES = 30;
const MIN_MINUTES = 10;

export function recommendNextCardio(
  targetMinutes: number,
  lastCardio: CardioLog | undefined,
  sessionMode: WorkoutSession['sessionMode']
): CardioSuggestion {
  if (!lastCardio) {
    return {
      minutes: targetMinutes,
      action: 'first_time',
      messageRu: `Первый раз: ${targetMinutes} мин в спокойном темпе, чтобы можно было говорить короткими фразами.`,
    };
  }

  if (sessionMode === 'deload' || sessionMode === 'soft_return') {
    return {
      minutes: Math.max(MIN_MINUTES, Math.min(15, lastCardio.minutes - 3)),
      speedKmh: lastCardio.speedKmh !== undefined ? Math.max(3, round1(lastCardio.speedKmh - 0.3)) : undefined,
      inclinePct: lastCardio.inclinePct !== undefined ? Math.max(0, lastCardio.inclinePct - 1) : undefined,
      level: lastCardio.level !== undefined ? Math.max(1, lastCardio.level - 1) : undefined,
      action: 'ease',
      messageRu: 'Спокойное восстановительное кардио без нагрузки.',
    };
  }

  if (sessionMode === 'easy_readiness') {
    return {
      minutes: Math.max(MIN_MINUTES, lastCardio.minutes - 5),
      speedKmh: lastCardio.speedKmh !== undefined ? Math.max(3, round1(lastCardio.speedKmh - 0.2)) : undefined,
      inclinePct: lastCardio.inclinePct,
      level: lastCardio.level,
      action: 'ease',
      messageRu: 'Щадящий режим: чуть короче и спокойнее обычного.',
    };
  }

  const rating = lastCardio.emojiRating ?? 3;

  if (rating <= 2) {
    if (lastCardio.minutes < MAX_MINUTES) {
      const minutes = Math.min(MAX_MINUTES, lastCardio.minutes + 2);
      return {
        minutes,
        speedKmh: lastCardio.speedKmh,
        inclinePct: lastCardio.inclinePct,
        level: lastCardio.level,
        action: 'increase',
        messageRu: `В прошлый раз было легко — добавим +2 мин (цель: ${minutes} мин).`,
      };
    }
    return {
      minutes: lastCardio.minutes,
      speedKmh: lastCardio.speedKmh !== undefined ? round1(lastCardio.speedKmh + 0.2) : undefined,
      inclinePct: lastCardio.inclinePct !== undefined ? Math.min(12, lastCardio.inclinePct + 1) : undefined,
      level: lastCardio.level !== undefined ? Math.min(20, lastCardio.level + 1) : undefined,
      action: 'increase',
      messageRu: 'Время уже отличное — можно слегка прибавить скорость, наклон или уровень.',
    };
  }

  if (rating === 3) {
    return {
      minutes: lastCardio.minutes,
      speedKmh: lastCardio.speedKmh,
      inclinePct: lastCardio.inclinePct,
      level: lastCardio.level,
      action: 'hold',
      messageRu: `Темп в самый раз — повторим ${lastCardio.minutes} мин.`,
    };
  }

  if (rating === 4) {
    return {
      minutes: lastCardio.minutes,
      speedKmh: lastCardio.speedKmh !== undefined ? Math.max(3, round1(lastCardio.speedKmh - 0.2)) : undefined,
      inclinePct: lastCardio.inclinePct !== undefined ? Math.max(0, lastCardio.inclinePct - 1) : undefined,
      level: lastCardio.level !== undefined ? Math.max(1, lastCardio.level - 1) : undefined,
      action: 'ease',
      messageRu: 'Было тяжеловато — держим время, но чуть снизим темп.',
    };
  }

  return {
    minutes: Math.max(MIN_MINUTES, lastCardio.minutes - 4),
    speedKmh: lastCardio.speedKmh !== undefined ? Math.max(3, round1(lastCardio.speedKmh - 0.4)) : undefined,
    inclinePct: lastCardio.inclinePct !== undefined ? Math.max(0, lastCardio.inclinePct - 1) : undefined,
    level: lastCardio.level !== undefined ? Math.max(1, lastCardio.level - 2) : undefined,
    action: 'ease',
    messageRu: 'Облегчим кардио на следующий раз — главное сохранить привычку.',
  };
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}
