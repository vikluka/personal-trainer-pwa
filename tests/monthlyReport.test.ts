import { describe, expect, it } from 'vitest';
import { buildMonthlyReport, formatMonthTitleRu } from '../src/engine/monthlyReport';
import type { WorkoutSession } from '../src/storage/schemas';

describe('monthlyReport (Stage 5)', () => {
  it('formats Russian month title', () => {
    expect(formatMonthTitleRu('2026-12')).toBe('Декабрь 2026');
    expect(formatMonthTitleRu('2027-01')).toBe('Январь 2027');
  });

  it('aggregates counts, tonnage, cardio and top improvements', () => {
    const s1: WorkoutSession = {
      id: '1',
      profileId: 'p1',
      programId: 'pr1',
      dayKey: 'A',
      dayTitle: 'А',
      status: 'completed',
      sessionMode: 'normal',
      readiness: 'ok',
      startedAt: '2026-12-05T10:00:00.000Z',
      durationMin: 60,
      warmupDone: true,
      cooldownDone: true,
      exercises: [
        {
          exerciseId: 'leg_press_machine',
          sets: [{ weightKg: 30, reps: 12, completed: true }],
          emojiRating: 2,
        },
      ],
      cardio: { machineId: 'elliptical', minutes: 15, distanceKm: 1.5 },
    };
    const s2: WorkoutSession = {
      ...s1,
      id: '2',
      startedAt: '2026-12-12T10:00:00.000Z',
      durationMin: 70,
      exercises: [
        {
          exerciseId: 'leg_press_machine',
          sets: [{ weightKg: 35, reps: 12, completed: true }],
          emojiRating: 3,
        },
      ],
      cardio: { machineId: 'elliptical', minutes: 20, distanceKm: 2.0 },
    };

    const report = buildMonthlyReport({
      monthKey: '2026-12',
      completedSessions: [s1, s2],
      achievements: [],
      exerciseNames: { leg_press_machine: 'Жим ногами' },
    });

    expect(report.workoutsCount).toBe(2);
    expect(report.totalMinutes).toBe(130);
    expect(report.totalTonnageKg).toBe(780);
    expect(report.tonnageComparisonRu).toBeTruthy();
    expect(report.cardioMinutes).toBe(35);
    expect(report.topImprovements[0].deltaKg).toBe(5);
    expect(report.avgEmojiRating).toBe(2.5);
  });
});
