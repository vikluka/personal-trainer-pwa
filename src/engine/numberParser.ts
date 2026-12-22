export interface ParseNumberResult {
  ok: true;
  value: number;
}

export interface ParseNumberError {
  ok: false;
  error: string;
}

/**
 * Разбирает вес или десятичное число из русской и международной клавиатуры iOS.
 * Принимает «7,5», «7.5», « 43 », «0». Отклоняет пустоту, текст, отрицательные числа.
 */
export function parseDecimalInput(
  raw: string,
  options: { min?: number; max?: number; allowZero?: boolean } = {}
): ParseNumberResult | ParseNumberError {
  const { min = 0, max = 500, allowZero = true } = options;
  const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');

  if (!cleaned) {
    return { ok: false, error: 'Введите число' };
  }

  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) {
    return { ok: false, error: 'Введите корректное число (например, 7,5 или 43)' };
  }

  const value = Number(cleaned);
  if (!Number.isFinite(value)) {
    return { ok: false, error: 'Некорректное число' };
  }

  if (value < 0) {
    return { ok: false, error: 'Вес не может быть отрицательным' };
  }

  if (!allowZero && value === 0) {
    return { ok: false, error: 'Значение должно быть больше 0' };
  }

  if (value < min || value > max) {
    return { ok: false, error: `Допустимый диапазон: от ${min} до ${max}` };
  }

  return { ok: true, value: Math.round(value * 100) / 100 };
}

/**
 * Форматирует вес в русском формате (с запятой для дробных: 7,5).
 */
export function formatWeightRu(weightKg: number): string {
  const rounded = Math.round(weightKg * 100) / 100;
  return String(rounded).replace('.', ',');
}
