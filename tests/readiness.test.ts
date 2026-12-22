import { describe, expect, it } from 'vitest';
import {
  adjustSetsForMode,
  detectSoftReturn,
  isPlannedDeloadWeek,
  resolveSessionMode,
  shouldSuggestReactiveDeload,
} from '../src/engine/readiness';
import type { TrainingProgram, WorkoutSession } from '../src/storage/schemas';

function makeSession(
  id: string,
  dateIso: string,
  overrides: Partial<WorkoutSession> = {}
): WorkoutSession {
  return {
    id,
    profileId: 'p1',
    programId: 'prog1',
    dayKey: 'A',
    dayTitle: 'А',
    status: 'completed',
    sessionMode: 'normal',
    readiness: 'ok',
    startedAt: dateIso,
    finishedAt: dateIso,
    durationMin: 60,
    warmupDone: true,
    cooldownDone: true,
    exercises: [{ exerciseId: 'leg_press_machine', sets: [], emojiRating: 3 }],
    ...overrides,
  };
}

describe('readiness, deload & soft return', () => {
  it('detects normal, 11–20 day and 21+ day pauses', () => {
    const last10 = [makeSession('s1', '2026-12-13T10:00:00.000Z')];
    expect(detectSoftReturn(last10, '2026-12-23T10:00:00.000Z').active).toBe(false);

    const last15 = [makeSession('s1', '2026-12-08T10:00:00.000Z')];
    const r15 = detectSoftReturn(last15, '2026-12-23T10:00:00.000Z');
    expect(r15.active).toBe(true);
    expect(r15.sessionsNeeded).toBe(1);
    expect(r15.reductionPct).toBe(0.1);

    const last25 = [makeSession('s1', '2026-11-28T10:00:00.000Z')];
    const r25 = detectSoftReturn(last25, '2026-12-23T10:00:00.000Z');
    expect(r25.active).toBe(true);
    expect(r25.sessionsNeeded).toBe(2);
    expect(r25.reductionPct).toBe(0.15);
  });

  it('triggers planned deload week accurately', () => {
    const prog = { deloadWeek: 4 } as TrainingProgram;
    expect(isPlannedDeloadWeek(prog, 8, 3)).toBe(false); // week 3
    expect(isPlannedDeloadWeek(prog, 9, 3)).toBe(true); // week 4
    expect(isPlannedDeloadWeek(prog, 12, 3)).toBe(false); // week 5
  });

  it('suggests reactive deload when tired + high effort over 14 days', () => {
    const sessions = [
      makeSession('1', '2026-12-12T10:00:00.000Z', {
        readiness: 'tired',
        exercises: [{ exerciseId: 'x', sets: [], emojiRating: 4 }],
      }),
      makeSession('2', '2026-12-15T10:00:00.000Z', {
        readiness: 'tired',
        exercises: [{ exerciseId: 'x', sets: [], emojiRating: 4 }],
      }),
      makeSession('3', '2026-12-18T10:00:00.000Z', {
        readiness: 'tired',
        exercises: [{ exerciseId: 'x', sets: [], emojiRating: 4 }],
      }),
      makeSession('4', '2026-12-21T10:00:00.000Z', {
        readiness: 'ok',
        exercises: [{ exerciseId: 'x', sets: [], emojiRating: 4 }],
      }),
    ];
    expect(shouldSuggestReactiveDeload(sessions, '2026-12-23T10:00:00.000Z')).toBe(true);
  });

  it('resolves session mode priority and adjusts sets', () => {
    expect(
      resolveSessionMode({ readiness: 'tired', softReturnActive: true, plannedDeload: true })
    ).toBe('soft_return');
    expect(
      resolveSessionMode({ readiness: 'tired', softReturnActive: false, plannedDeload: false })
    ).toBe('easy_readiness');
    expect(adjustSetsForMode(3, 'easy_readiness')).toBe(2);
    expect(adjustSetsForMode(2, 'easy_readiness')).toBe(2);
    expect(adjustSetsForMode(3, 'deload')).toBe(2);
    expect(adjustSetsForMode(4, 'soft_return')).toBe(2);
  });
});
