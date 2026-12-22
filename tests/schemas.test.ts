import { describe, expect, it } from 'vitest';
import {
  FullBackupSchema,
  MachineNoteSchema,
  TrainingProgramSchema,
  UserProfileSchema,
  WorkoutSessionSchema,
} from '../src/storage/schemas';

describe('storage schemas (Stage 1)', () => {
  const now = '2026-12-23T00:00:00.000Z';

  const sampleProfile = {
    id: 'profile-natalya',
    name: 'Наталья',
    sex: 'female' as const,
    age: 48,
    level: 'zero' as const,
    goal: 'weight_loss_habit' as const,
    limitations: ['none' as const],
    frequencyPerWeek: 3 as const,
    sessionMinutes: 80 as const,
    gymPreset: 'ddx_technogym' as const,
    activeProgramId: 'prog-1',
    rotationIndex: 0,
    settings: {
      theme: 'dark' as const,
      showRirRpe: false,
    },
    createdAt: now,
  };

  it('validates a valid user profile', () => {
    expect(UserProfileSchema.parse(sampleProfile).name).toBe('Наталья');
  });

  it('validates a program, session, machine note and full backup', () => {
    const program = {
      id: 'prog-1',
      profileId: sampleProfile.id,
      title: 'Месяц 1 — Адаптация',
      monthNumber: 1,
      phase: 'adaptation' as const,
      weeksPlanned: 4,
      deloadWeek: 4,
      source: 'builtin' as const,
      status: 'active' as const,
      createdAt: now,
      days: [
        {
          key: 'A' as const,
          title: 'Тренировка А',
          warmupIds: ['warmup_1'],
          exercises: [
            {
              exerciseId: 'leg_press_machine',
              targetSets: 2,
              repRange: [12, 15] as [number, number],
              restHint: '1–2 мин по самочувствию',
              targetRir: 3,
              progressionRule: 'double_progression' as const,
            },
          ],
          cardio: {
            machineId: 'elliptical' as const,
            minutes: 15,
          },
          cooldownIds: ['stretch_1'],
        },
      ],
    };

    const session = {
      id: 'sess-1',
      profileId: sampleProfile.id,
      programId: program.id,
      dayKey: 'A' as const,
      dayTitle: 'Тренировка А',
      status: 'completed' as const,
      sessionMode: 'normal' as const,
      readiness: 'ok' as const,
      startedAt: now,
      finishedAt: now,
      durationMin: 65,
      warmupDone: true,
      cooldownDone: true,
      exercises: [
        {
          exerciseId: 'leg_press_machine',
          sets: [{ weightKg: 42.5, reps: 12, completed: true, completedAt: now }],
          emojiRating: 3 as const,
          rirEquivalent: 2,
          rpeEquivalent: 8,
        },
      ],
    };

    const note = {
      profileId: sampleProfile.id,
      exerciseId: 'leg_press_machine',
      note: 'сиденье 4, стек 5 кг',
      weightStepKg: 5,
      updatedAt: now,
    };

    expect(TrainingProgramSchema.parse(program).monthNumber).toBe(1);
    expect(WorkoutSessionSchema.parse(session).exercises[0].sets[0].weightKg).toBe(42.5);
    expect(MachineNoteSchema.parse(note).weightStepKg).toBe(5);
    expect(
      FullBackupSchema.parse({
        schemaVersion: 1,
        exportType: 'full_backup',
        exportedAt: now,
        profile: sampleProfile,
        programs: [program],
        sessions: [session],
        machineNotes: [note],
        achievements: [],
      }).exportType
    ).toBe('full_backup');
  });

  it('rejects broken profile or negative weight', () => {
    expect(() =>
      UserProfileSchema.parse({ ...sampleProfile, name: '' })
    ).toThrow();
    expect(() =>
      WorkoutSessionSchema.parse({
        id: 'bad',
        profileId: 'p',
        programId: 'pr',
        dayKey: 'A',
        dayTitle: 'A',
        status: 'completed',
        sessionMode: 'normal',
        startedAt: now,
        warmupDone: true,
        cooldownDone: true,
        exercises: [{ exerciseId: 'x', sets: [{ weightKg: -5, reps: 10, completed: true }] }],
      })
    ).toThrow();
  });
});
