export type EmojiRating = 1 | 2 | 3 | 4 | 5;

export interface DifficultyLevelInfo {
  rating: EmojiRating;
  emoji: string;
  labelRu: string;
  hintRu: string;
  rirNumeric: number;
  rirLabel: string;
  rpeNumeric: number;
}

export const DIFFICULTY_SCALE: DifficultyLevelInfo[] = [
  {
    rating: 1,
    emoji: '😌',
    labelRu: 'Очень легко',
    hintRu: 'Можно было сделать ещё 4+ повторения',
    rirNumeric: 4.5,
    rirLabel: '4+',
    rpeNumeric: 5.5,
  },
  {
    rating: 2,
    emoji: '🙂',
    labelRu: 'Легко',
    hintRu: 'Оставалось ~3 спокойных повторения в запасе',
    rirNumeric: 3,
    rirLabel: '3',
    rpeNumeric: 7,
  },
  {
    rating: 3,
    emoji: '😊',
    labelRu: 'В самый раз',
    hintRu: 'Отлично! Осталось ~2 чистых повторения',
    rirNumeric: 2,
    rirLabel: '2',
    rpeNumeric: 8,
  },
  {
    rating: 4,
    emoji: '😮‍💨',
    labelRu: 'Тяжело',
    hintRu: 'На грани: осталось ~1 повторение в запасе',
    rirNumeric: 1,
    rirLabel: '1',
    rpeNumeric: 9,
  },
  {
    rating: 5,
    emoji: '🥵',
    labelRu: 'Очень тяжело',
    hintRu: 'На пределе, не вышло доделать или поплыла техника',
    rirNumeric: 0,
    rirLabel: '0',
    rpeNumeric: 10,
  },
];

export function getDifficultyInfo(rating: EmojiRating): DifficultyLevelInfo {
  return DIFFICULTY_SCALE[rating - 1];
}

export function ratingToRirRpe(rating: EmojiRating): { rir: number; rpe: number; rirLabel: string } {
  const info = getDifficultyInfo(rating);
  return { rir: info.rirNumeric, rpe: info.rpeNumeric, rirLabel: info.rirLabel };
}
