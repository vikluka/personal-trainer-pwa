import { describe, expect, it } from 'vitest';
import { formatWeightRu, parseDecimalInput } from '../src/engine/numberParser';

describe('numberParser', () => {
  it('accepts comma and dot decimals from iOS Russian keypad', () => {
    expect(parseDecimalInput('7,5')).toEqual({ ok: true, value: 7.5 });
    expect(parseDecimalInput('7.5')).toEqual({ ok: true, value: 7.5 });
    expect(parseDecimalInput(' 43 ')).toEqual({ ok: true, value: 43 });
    expect(parseDecimalInput('12,25')).toEqual({ ok: true, value: 12.25 });
    expect(parseDecimalInput('0')).toEqual({ ok: true, value: 0 });
  });

  it('rejects empty, text, negative and out-of-range inputs', () => {
    expect(parseDecimalInput('').ok).toBe(false);
    expect(parseDecimalInput('   ').ok).toBe(false);
    expect(parseDecimalInput('девять').ok).toBe(false);
    expect(parseDecimalInput('-5').ok).toBe(false);
    expect(parseDecimalInput('0', { allowZero: false }).ok).toBe(false);
    expect(parseDecimalInput('600').ok).toBe(false);
  });

  it('formats weights with Russian comma', () => {
    expect(formatWeightRu(7.5)).toBe('7,5');
    expect(formatWeightRu(40)).toBe('40');
  });
});
