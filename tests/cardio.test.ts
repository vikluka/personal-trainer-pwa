import { describe, expect, it } from 'vitest';
import { recommendNextCardio } from '../src/engine/cardio';

describe('cardio adaptive logic', () => {
  it('handles first cardio session', () => {
    const res = recommendNextCardio(15, undefined, 'normal');
    expect(res.action).toBe('first_time');
    expect(res.minutes).toBe(15);
  });

  it('increases minutes when easy, caps at 30 then bumps intensity', () => {
    const step1 = recommendNextCardio(
      15,
      { machineId: 'elliptical', minutes: 15, emojiRating: 2 },
      'normal'
    );
    expect(step1.action).toBe('increase');
    expect(step1.minutes).toBe(17);

    const step2 = recommendNextCardio(
      30,
      { machineId: 'treadmill', minutes: 30, speedKmh: 5.0, inclinePct: 2, emojiRating: 1 },
      'normal'
    );
    expect(step2.action).toBe('increase');
    expect(step2.speedKmh).toBe(5.2);
    expect(step2.inclinePct).toBe(3);
  });

  it('holds on rating 3 and eases on rating 4–5', () => {
    expect(
      recommendNextCardio(15, { machineId: 'elliptical', minutes: 18, emojiRating: 3 }, 'normal')
        .minutes
    ).toBe(18);
    expect(
      recommendNextCardio(
        15,
        { machineId: 'treadmill', minutes: 18, speedKmh: 5.5, emojiRating: 4 },
        'normal'
      ).speedKmh
    ).toBe(5.3);
    expect(
      recommendNextLoadCardioHard()
    ).toBe(14);
  });

  it('eases cardio during easy_readiness', () => {
    const res = recommendNextCardio(
      20,
      { machineId: 'elliptical', minutes: 20, emojiRating: 2 },
      'easy_readiness'
    );
    expect(res.action).toBe('ease');
    expect(res.minutes).toBe(15);
  });
});

function recommendNextLoadCardioHard() {
  return recommendNextCardio(15, { machineId: 'elliptical', minutes: 18, emojiRating: 5 }, 'normal')
    .minutes;
}
