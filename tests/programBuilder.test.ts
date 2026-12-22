import { describe, expect, it } from 'vitest';
import { buildStarterProgram } from '../src/engine/programBuilder';
import { TrainingProgramSchema } from '../src/storage/schemas';

describe('programBuilder', () => {
  const now = '2026-12-23T00:00:00.000Z';

  it('creates a valid gentle A/B/C program for zero-experience user (Natalya)', () => {
    const prog = buildStarterProgram(
      {
        id: 'p-natalya',
        level: 'zero',
        goal: 'weight_loss_habit',
        limitations: ['none'],
        frequencyPerWeek: 3,
        sessionMinutes: 80,
        gymPreset: 'ddx_technogym',
      },
      'prog-1',
      now
    );

    expect(() => TrainingProgramSchema.parse(prog)).not.toThrow();
    expect(prog.days.map((d) => d.key)).toEqual(['A', 'B', 'C']);
    expect(prog.deloadWeek).toBe(4);
    expect(prog.days[0].exercises[0].repRange).toEqual([12, 15]);
    expect(prog.days[0].exercises[0].targetSets).toBe(2);
    expect(prog.days[0].cardio.minutes).toBe(20);
  });

  it('substitutes exercises for knee and back limitations', () => {
    const prog = buildStarterProgram(
      {
        id: 'p-lim',
        level: 'beginner',
        goal: 'tone_endurance',
        limitations: ['knees', 'back'],
        frequencyPerWeek: 2,
        sessionMinutes: 60,
        gymPreset: 'ddx_technogym',
      },
      'prog-2',
      now
    );

    expect(prog.days[0].exercises[0].exerciseId).toBe('glute_bridge_bodyweight');
    expect(prog.days[1].cardio.machineId).toBe('bike_recumbent');
    expect(prog.days[2].exercises[3].exerciseId).toBe('bird_dog');
  });

  it('builds a denser intermediate profile (Vik)', () => {
    const prog = buildStarterProgram(
      {
        id: 'p-vik',
        level: 'intermediate',
        goal: 'strength',
        limitations: ['none'],
        frequencyPerWeek: 3,
        sessionMinutes: 80,
        gymPreset: 'ddx_technogym',
      },
      'prog-3',
      now
    );

    expect(prog.days[0].exercises[0].targetSets).toBe(3);
    expect(prog.days[0].exercises[0].repRange).toEqual([8, 12]);
    expect(prog.deloadWeek).toBe(5);
  });
});
