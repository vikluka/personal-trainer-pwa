import { describe, expect, it } from 'vitest';
import {
  computeSessionTonnage,
  computeWorkoutHighlights,
  estimate1RM,
} from '../src/engine/analytics';
import { ratingToRirRpe } from '../src/engine/difficulty';
import type { WorkoutSession } from '../src/storage/schemas';

describe('analytics & difficulty mapping', () => {
  it('maps 5 emojis cleanly to RIR/RPE', () => {
    expect(ratingToRirRpe(1)).toEqual({ rir: 4.5, rpe: 5.5, rirLabel: '4+' });
    expect(ratingToRirRpe(3)).toEqual({ rir: 2, rpe: 8, rirLabel: '2' });
    expect(ratingToRirRpe(5)).toEqual({ rir: 0, rpe: 10, rirLabel: '0' });
  });

  it('estimates 1RM with Epley up to 15 reps only', () => {
    expect(estimate1RM(40, 1)).toBe(40);
    expect(estimate1RM(30, 10)).toBe(40);
    expect(estimate1RM(20, 20)).toBeNull();
    expect(estimate1RM(0, 10)).toBeNull();
  });

  it('computes tonnage excluding bodyweight and detects highlights', () => {
    const prev: WorkoutSession = {
      id: 's1',
      profileId: 'p1',
      programId: 'pr1',
      dayKey: 'A',
      dayTitle: 'А',
      status: 'completed',
      sessionMode: 'normal',
      startedAt: '2026-12-20T10:00:00.000Z',
      warmupDone: true,
      cooldownDone: true,
      exercises: [
        {
          exerciseId: 'leg_press_machine',
          sets: [
            { weightKg: 30, reps: 12, completed: true },
            { weightKg: 0, reps: 10, completed: true },
          ],
          emojiRating: 3,
        },
      ],
    };

    const curr: WorkoutSession = {
      ...prev,
      id: 's2',
      startedAt: '2026-12-23T10:00:00.000Z',
      exercises: [
        {
          exerciseId: 'leg_press_machine',
          sets: [{ weightKg: 35, reps: 12, completed: true }],
          emojiRating: 3,
        },
      ],
    };

    expect(computeSessionTonnage(prev)).toBe(360);
    const wins = computeWorkoutHighlights(curr, [prev], {
      leg_press_machine: 'Жим ногами',
    });
    expect(wins[0]).toContain('30 → 35 кг');
  });
});
