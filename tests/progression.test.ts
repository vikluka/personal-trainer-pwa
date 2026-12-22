import { describe, expect, it } from 'vitest';
import { recommendNextLoad } from '../src/engine/progression';

describe('progression engine (double progression)', () => {
  it('does not force a starting weight on first attempt', () => {
    const res = recommendNextLoad({
      repRange: [12, 15],
      defaultStepKg: 5,
      sessionMode: 'normal',
      history: [],
    });
    expect(res.action).toBe('first_time');
    expect(res.suggestedWeightKg).toBeNull();
    expect(res.suggestedReps).toBe(12);
  });

  it('increases weight snapped to machine stack step when hitting max reps easily', () => {
    const res = recommendNextLoad({
      repRange: [12, 15],
      defaultStepKg: 2.5,
      machineWeightStepKg: 5,
      sessionMode: 'normal',
      history: [
        {
          sessionMode: 'normal',
          sets: [
            { weightKg: 20, reps: 15, completed: true },
            { weightKg: 20, reps: 15, completed: true },
          ],
          emojiRating: 2,
        },
      ],
    });
    expect(res.action).toBe('increase_weight');
    expect(res.suggestedWeightKg).toBe(25);
    expect(res.suggestedReps).toBe(12);
  });

  it('consolidates first time hitting max reps at rating 3, increases on second', () => {
    const sessionMax = {
      sessionMode: 'normal' as const,
      sets: [
        { weightKg: 20, reps: 15, completed: true },
        { weightKg: 20, reps: 15, completed: true },
      ],
      emojiRating: 3 as const,
    };

    const once = recommendNextLoad({
      repRange: [12, 15],
      defaultStepKg: 5,
      sessionMode: 'normal',
      history: [sessionMax],
    });
    expect(once.action).toBe('hold');
    expect(once.suggestedWeightKg).toBe(20);

    const twice = recommendNextLoad({
      repRange: [12, 15],
      defaultStepKg: 5,
      sessionMode: 'normal',
      history: [sessionMax, sessionMax],
    });
    expect(twice.action).toBe('increase_weight');
    expect(twice.suggestedWeightKg).toBe(25);
  });

  it('adds +1 rep inside range when rating is comfortable', () => {
    const res = recommendNextLoad({
      repRange: [12, 15],
      defaultStepKg: 5,
      sessionMode: 'normal',
      history: [
        {
          sessionMode: 'normal',
          sets: [
            { weightKg: 30, reps: 13, completed: true },
            { weightKg: 30, reps: 12, completed: true },
          ],
          emojiRating: 3,
        },
      ],
    });
    expect(res.action).toBe('increase_reps');
    expect(res.suggestedWeightKg).toBe(30);
    expect(res.suggestedReps).toBe(13);
  });

  it('holds weight when rating is 4 (hard)', () => {
    const res = recommendNextLoad({
      repRange: [12, 15],
      defaultStepKg: 5,
      sessionMode: 'normal',
      history: [
        {
          sessionMode: 'normal',
          sets: [{ weightKg: 30, reps: 15, completed: true }],
          emojiRating: 4,
        },
      ],
    });
    expect(res.action).toBe('hold');
    expect(res.suggestedWeightKg).toBe(30);
  });

  it('deloads by ~10% on rating 5 or 3 consecutive misses below minReps', () => {
    const byRating5 = recommendNextLoad({
      repRange: [12, 15],
      defaultStepKg: 5,
      sessionMode: 'normal',
      history: [
        {
          sessionMode: 'normal',
          sets: [{ weightKg: 50, reps: 10, completed: true }],
          emojiRating: 5,
        },
      ],
    });
    expect(byRating5.action).toBe('deload_10pct');
    expect(byRating5.suggestedWeightKg).toBe(45);

    const miss = {
      sessionMode: 'normal' as const,
      sets: [{ weightKg: 50, reps: 10, completed: true }],
      emojiRating: 3 as const,
    };
    const byThreeMisses = recommendNextLoad({
      repRange: [12, 15],
      defaultStepKg: 5,
      sessionMode: 'normal',
      history: [miss, miss, miss],
    });
    expect(byThreeMisses.action).toBe('deload_10pct');
    expect(byThreeMisses.suggestedWeightKg).toBe(45);
  });

  it('never increases weight in easy_readiness, deload or soft_return mode', () => {
    const easyHistory = [
      {
        sessionMode: 'normal' as const,
        sets: [{ weightKg: 40, reps: 15, completed: true }],
        emojiRating: 1 as const,
      },
    ];

    expect(
      recommendNextLoad({
        repRange: [12, 15],
        defaultStepKg: 5,
        sessionMode: 'easy_readiness',
        history: easyHistory,
      }).suggestedWeightKg
    ).toBe(40);

    expect(
      recommendNextLoad({
        repRange: [12, 15],
        defaultStepKg: 5,
        sessionMode: 'soft_return',
        softReturnReductionPct: 0.15,
        history: easyHistory,
      }).suggestedWeightKg
    ).toBe(30);
  });

  it('handles bodyweight exercises (0 kg) gracefully', () => {
    const upgrade = recommendNextLoad({
      repRange: [10, 12],
      defaultStepKg: 0,
      sessionMode: 'normal',
      history: [
        {
          sessionMode: 'normal',
          sets: [{ weightKg: 0, reps: 18, completed: true }],
          emojiRating: 2,
        },
      ],
    });
    expect(upgrade.action).toBe('bodyweight_upgrade');
  });
});
