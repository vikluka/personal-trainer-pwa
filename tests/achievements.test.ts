import { describe, expect, it } from 'vitest';
import { BADGE_DEFINITIONS, evaluateEarnedBadges } from '../src/data/achievements';
import type { WorkoutSession } from '../src/storage/schemas';

function makeSess(
  id: string,
  startedAt: string,
  weight = 20,
  reps = 12,
  cardioMin = 15,
  exId = 'leg_press_machine'
): WorkoutSession {
  return {
    id,
    profileId: 'p1',
    programId: 'pr1',
    dayKey: 'A',
    dayTitle: 'А',
    status: 'completed',
    sessionMode: 'normal',
    startedAt,
    finishedAt: startedAt,
    durationMin: 60,
    warmupDone: true,
    cooldownDone: true,
    exercises: [{ exerciseId: exId, sets: [{ weightKg: weight, reps, completed: true }], emojiRating: 3 }],
    cardio: { machineId: 'elliptical', minutes: cardioMin },
  };
}

describe('achievements (Stage 5)', () => {
  it('defines exactly 15 unique gender-neutral badges', () => {
    expect(BADGE_DEFINITIONS).toHaveLength(15);
    const ids = new Set(BADGE_DEFINITIONS.map((b) => b.id));
    expect(ids.size).toBe(15);
    const gendered = /не доделала|доделала|бодрая|устала|вернулась|сделала|смогла/i;
    for (const b of BADGE_DEFINITIONS) {
      expect(gendered.test(`${b.titleRu} ${b.conditionRu}`)).toBe(false);
    }
  });

  it('awards cumulative badges without duplicates and keeps back_in_game', () => {
    const sessions = [
      makeSess('s1', '2026-12-01T10:00:00.000Z', 20, 12, 20),
      makeSess('s2', '2026-12-03T10:00:00.000Z', 25, 12, 20),
      makeSess('s3', '2026-12-20T10:00:00.000Z', 25, 12, 25),
    ];
    const earned = evaluateEarnedBadges(sessions).map((e) => e.badgeId);
    expect(earned).toContain('first_step');
    expect(earned).toContain('three_done');
    expect(earned).toContain('week_in_rhythm');
    expect(earned).toContain('first_weight_up');
    expect(earned).toContain('cardio_step');
    expect(earned).toContain('back_in_game');
    expect(new Set(earned).size).toBe(earned.length);
  });

  it('awards steady_month at 8 workouts and three_months across 3 months', () => {
    const sessions: WorkoutSession[] = [];
    for (let i = 1; i <= 8; i++) {
      sessions.push(makeSess(`m-${i}`, `2027-01-${String(i * 3).padStart(2, '0')}T10:00:00.000Z`, 20, 12, 10));
    }
    sessions.push(makeSess('m2', '2027-02-05T10:00:00.000Z', 20, 12, 10));
    sessions.push(makeSess('m3', '2027-03-05T10:00:00.000Z', 20, 12, 10));

    const earned = evaluateEarnedBadges(sessions).map((e) => e.badgeId);
    expect(earned).toContain('steady_month');
    expect(earned).toContain('ten_total');
    expect(earned).toContain('three_months');
  });
});
