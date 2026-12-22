import { describe, expect, it } from 'vitest';
import {
  buildAiMonthlyMarkdown,
  buildFullBackup,
  computeProgramDiff,
  makeBackupFilename,
  makeReportFilename,
  parseFullBackupJson,
  parseProgramUpdateJson,
  remapBackupAsNewProfile,
  shouldRemindBackup,
  slugifyProfileName,
} from '../src/engine/exportImport';
import type {
  Achievement,
  MachineNote,
  ProgramUpdate,
  TrainingProgram,
  UserProfile,
  WorkoutSession,
} from '../src/storage/schemas';

const SAMPLE_PROFILE: UserProfile = {
  id: 'profile-orig-1',
  name: 'Наталья',
  sex: 'female',
  age: 48,
  level: 'zero',
  goal: 'weight_loss_habit',
  limitations: ['knees'],
  frequencyPerWeek: 3,
  sessionMinutes: 60,
  gymPreset: 'ddx_technogym',
  activeProgramId: 'prog-orig-1',
  rotationIndex: 1,
  settings: {
    theme: 'dark',
    showRirRpe: false,
  },
  createdAt: '2026-11-01T10:00:00.000Z',
};

const SAMPLE_PROGRAM: TrainingProgram = {
  id: 'prog-orig-1',
  profileId: 'profile-orig-1',
  title: 'Месяц 1 — Адаптация',
  monthNumber: 1,
  phase: 'adaptation',
  weeksPlanned: 4,
  deloadWeek: 4,
  source: 'builtin',
  status: 'active',
  createdAt: '2026-11-01T10:00:00.000Z',
  days: [
    {
      key: 'A',
      title: 'День А — Всё тело',
      warmupIds: ['warmup-march'],
      exercises: [
        {
          exerciseId: 'leg-press-machine',
          targetSets: 3,
          repRange: [12, 15],
          restHint: '1–2 мин',
          targetRir: 3,
          progressionRule: 'double_progression',
        },
        {
          exerciseId: 'chest-press-machine',
          targetSets: 2,
          repRange: [12, 15],
          restHint: '1–2 мин',
          targetRir: 3,
          progressionRule: 'double_progression',
        },
      ],
      cardio: { machineId: 'treadmill', minutes: 15, speedKmh: 4.5, inclinePct: 2 },
      cooldownIds: ['cooldown-breathing'],
    },
  ],
};

const SAMPLE_SESSIONS: WorkoutSession[] = [
  {
    id: 'sess-orig-1',
    profileId: 'profile-orig-1',
    programId: 'prog-orig-1',
    dayKey: 'A',
    dayTitle: 'День А — Всё тело',
    status: 'completed',
    sessionMode: 'normal',
    readiness: 'great',
    startedAt: '2026-12-01T10:00:00.000Z',
    finishedAt: '2026-12-01T11:00:00.000Z',
    durationMin: 60,
    warmupDone: true,
    cooldownDone: true,
    exercises: [
      {
        exerciseId: 'leg-press-machine',
        sets: [
          { weightKg: 20, reps: 12, completed: true },
          { weightKg: 20, reps: 12, completed: true },
        ],
        emojiRating: 2,
        rirEquivalent: 3,
        rpeEquivalent: 7,
      },
    ],
    cardio: { machineId: 'treadmill', minutes: 15, speedKmh: 4.5, inclinePct: 2, distanceKm: 1.1, emojiRating: 2 },
  },
  {
    id: 'sess-orig-2',
    profileId: 'profile-orig-1',
    programId: 'prog-orig-1',
    dayKey: 'A',
    dayTitle: 'День А — Всё тело',
    status: 'completed',
    sessionMode: 'normal',
    readiness: 'ok',
    startedAt: '2026-12-10T10:00:00.000Z',
    finishedAt: '2026-12-10T11:05:00.000Z',
    durationMin: 65,
    warmupDone: true,
    cooldownDone: true,
    exercises: [
      {
        exerciseId: 'leg-press-machine',
        sets: [
          { weightKg: 25, reps: 14, completed: true },
          { weightKg: 25, reps: 13, completed: true },
        ],
        emojiRating: 3,
        rirEquivalent: 2,
        rpeEquivalent: 8,
      },
    ],
    cardio: { machineId: 'treadmill', minutes: 18, speedKmh: 4.8, inclinePct: 3, distanceKm: 1.4, emojiRating: 3 },
  },
];

const SAMPLE_NOTES: MachineNote[] = [
  {
    profileId: 'profile-orig-1',
    exerciseId: 'leg-press-machine',
    note: 'сиденье 4, шаг 5 кг',
    weightStepKg: 5,
    updatedAt: '2026-12-01T10:20:00.000Z',
  },
];

const SAMPLE_BADGES: Achievement[] = [
  {
    profileId: 'profile-orig-1',
    badgeId: 'first-step',
    unlockedAt: '2026-12-01T11:00:00.000Z',
    workoutId: 'sess-orig-1',
    description: 'Первая тренировка завершена',
  },
];

const VALID_IDS = new Set([
  'warmup-march',
  'leg-press-machine',
  'chest-press-machine',
  'lat-pulldown-machine',
  'cooldown-breathing',
]);

const NAMES: Record<string, string> = {
  'warmup-march': 'Марш на месте',
  'leg-press-machine': 'Жим ногами в тренажёре',
  'chest-press-machine': 'Жим от груди сидя',
  'lat-pulldown-machine': 'Тяга верхнего блока',
  'cooldown-breathing': 'Спокойное дыхание',
};

describe('exportImport', () => {
  it('транслитерирует имена для файлов и формирует корректные имена', () => {
    expect(slugifyProfileName('Наталья')).toBe('natalya');
    expect(slugifyProfileName('  Виктор 2026! ')).toBe('viktor-2026');
    expect(slugifyProfileName('***')).toBe('profile');
    expect(makeBackupFilename('Наталья', '2026-12-23T10:00:00Z')).toBe(
      'personal-trainer-natalya-2026-12-23.json'
    );
    expect(makeReportFilename('Наталья', '2026-12')).toBe('report-natalya-2026-12.md');
  });

  it('выполняет полный round-trip резервной копии JSON', () => {
    const backup = buildFullBackup({
      profile: SAMPLE_PROFILE,
      programs: [SAMPLE_PROGRAM],
      sessions: SAMPLE_SESSIONS,
      machineNotes: SAMPLE_NOTES,
      achievements: SAMPLE_BADGES,
      exportedAt: '2026-12-23T12:00:00.000Z',
    });

    const raw = JSON.stringify(backup);
    const parsed = parseFullBackupJson(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.profile.name).toBe('Наталья');
      expect(parsed.data.sessions).toHaveLength(2);
      expect(parsed.data.programs).toHaveLength(1);
      expect(parsed.data.machineNotes[0].note).toBe('сиденье 4, шаг 5 кг');
      expect(parsed.data.achievements).toHaveLength(1);
    }
  });

  it('отклоняет битый или чужой JSON резервной копии с понятной ошибкой на русском', () => {
    const broken = parseFullBackupJson('{not valid json');
    expect(broken.ok).toBe(false);
    if (!broken.ok) expect(broken.errorRu).toContain('JSON');

    const wrongType = parseFullBackupJson(
      JSON.stringify({ schemaVersion: 1, exportType: 'program_update' })
    );
    expect(wrongType.ok).toBe(false);
    if (!wrongType.ok) expect(wrongType.errorRu).toContain('program_update');

    const wrongVer = parseFullBackupJson(
      JSON.stringify({ schemaVersion: 99, exportType: 'full_backup' })
    );
    expect(wrongVer.ok).toBe(false);
    if (!wrongVer.ok) expect(wrongVer.errorRu).toContain('99');
  });

  it('валидирует program_update JSON и отклоняет неизвестные exerciseId и кривой repRange', () => {
    const validUpdate: ProgramUpdate = {
      schemaVersion: 1,
      exportType: 'program_update',
      title: 'Месяц 2 — Укрепление',
      monthNumber: 2,
      phase: 'base',
      weeksPlanned: 4,
      deloadWeek: 4,
      days: [
        {
          key: 'A',
          title: 'День А — Обновлённый',
          warmupIds: ['warmup-march'],
          exercises: [
            {
              exerciseId: 'leg-press-machine',
              targetSets: 3,
              repRange: [10, 12],
              restHint: '1–2 мин',
              targetRir: 2,
              progressionRule: 'double_progression',
            },
            {
              exerciseId: 'lat-pulldown-machine',
              targetSets: 3,
              repRange: [12, 15],
              restHint: '1–2 мин',
              targetRir: 2,
              progressionRule: 'double_progression',
            },
          ],
          cardio: { machineId: 'elliptical', minutes: 20 },
          cooldownIds: ['cooldown-breathing'],
        },
      ],
    };

    const okRes = parseProgramUpdateJson(JSON.stringify(validUpdate), VALID_IDS);
    expect(okRes.ok).toBe(true);

    const unknownEx = structuredClone(validUpdate);
    unknownEx.days[0].exercises[1].exerciseId = 'magic-squat-9000';
    const badExRes = parseProgramUpdateJson(JSON.stringify(unknownEx), VALID_IDS);
    expect(badExRes.ok).toBe(false);
    if (!badExRes.ok) {
      expect(badExRes.details?.join(' ')).toContain('magic-squat-9000');
    }

    const badRange = structuredClone(validUpdate);
    badRange.days[0].exercises[0].repRange = [15, 10];
    const badRangeRes = parseProgramUpdateJson(JSON.stringify(badRange), VALID_IDS);
    expect(badRangeRes.ok).toBe(false);
    if (!badRangeRes.ok) {
      expect(badRangeRes.errorRu).toContain('диапазон');
    }
  });

  it('корректно считает diff между текущей и новой программой без мутации истории', () => {
    const incoming: ProgramUpdate = {
      schemaVersion: 1,
      exportType: 'program_update',
      title: 'Месяц 2',
      monthNumber: 2,
      phase: 'base',
      weeksPlanned: 4,
      days: [
        {
          key: 'A',
          title: 'День А',
          warmupIds: ['warmup-march'],
          exercises: [
            {
              exerciseId: 'leg-press-machine',
              targetSets: 3,
              repRange: [10, 12],
              restHint: '1–2 мин',
              targetRir: 2,
              progressionRule: 'double_progression',
            },
            {
              exerciseId: 'lat-pulldown-machine',
              targetSets: 3,
              repRange: [12, 15],
              restHint: '1–2 мин',
              targetRir: 2,
              progressionRule: 'double_progression',
            },
          ],
          cardio: { machineId: 'elliptical', minutes: 20 },
          cooldownIds: ['cooldown-breathing'],
        },
      ],
    };

    const sessionsSnapshot = JSON.stringify(SAMPLE_SESSIONS);
    const diff = computeProgramDiff(SAMPLE_PROGRAM, incoming, NAMES);
    expect(diff.addedCount).toBe(1);
    expect(diff.removedCount).toBe(1);
    expect(diff.changedCount).toBe(1);
    expect(diff.days[0].cardioChangeRu).toContain('Эллиптический тренажёр, 20 мин');
    expect(JSON.stringify(SAMPLE_SESSIONS)).toBe(sessionsSnapshot);
  });

  it('пересоздаёт ID при восстановлении как новый профиль и сохраняет все связи', () => {
    const backup = buildFullBackup({
      profile: SAMPLE_PROFILE,
      programs: [SAMPLE_PROGRAM],
      sessions: SAMPLE_SESSIONS,
      machineNotes: SAMPLE_NOTES,
      achievements: SAMPLE_BADGES,
      exportedAt: '2026-12-23T12:00:00.000Z',
    });

    const remapped = remapBackupAsNewProfile(backup);
    expect(remapped.profile.id).not.toBe(SAMPLE_PROFILE.id);
    expect(remapped.programs[0].id).not.toBe(SAMPLE_PROGRAM.id);
    expect(remapped.profile.activeProgramId).toBe(remapped.programs[0].id);
    expect(remapped.programs[0].profileId).toBe(remapped.profile.id);
    expect(remapped.sessions[0].profileId).toBe(remapped.profile.id);
    expect(remapped.sessions[0].programId).toBe(remapped.programs[0].id);
    expect(remapped.machineNotes[0].profileId).toBe(remapped.profile.id);
    expect(remapped.achievements[0].profileId).toBe(remapped.profile.id);
    expect(remapped.achievements[0].workoutId).toBe(remapped.sessions[0].id);
  });

  it('генерирует компактный отчёт месяца .md с таблицами и готовым промптом для ИИ', () => {
    const md = buildAiMonthlyMarkdown({
      profile: SAMPLE_PROFILE,
      activeProgram: SAMPLE_PROGRAM,
      monthKey: '2026-12',
      completedSessions: SAMPLE_SESSIONS,
      machineNotes: { 'leg-press-machine': SAMPLE_NOTES[0] },
      achievements: SAMPLE_BADGES,
      exerciseNames: NAMES,
      catalogIdGroups: {
        warmup: ['warmup-march'],
        strength: ['leg-press-machine', 'chest-press-machine', 'lat-pulldown-machine'],
        core: [],
        cardio: ['treadmill', 'elliptical'],
        cooldown: ['cooldown-breathing'],
      },
    });

    expect(md).toContain('# Отчёт тренировок для ИИ — Декабрь 2026');
    expect(md).toContain('Жим ногами в тренажёре (`leg-press-machine`)');
    expect(md).toContain('20 → 25 кг (+5)');
    expect(md).toContain('сиденье 4, шаг 5 кг');
    expect(md).toContain('Беговая дорожка (`treadmill`)');
    expect(md).toContain('program_update');
    expect(md).toContain('lat-pulldown-machine');
    expect(md).not.toContain('мог(ла)');
  });

  it('напоминает о резервной копии через 30 дней или 10 тренировок', () => {
    const fresh = shouldRemindBackup({
      lastBackupAt: '2026-12-20T10:00:00.000Z',
      completedSessions: SAMPLE_SESSIONS,
      nowIso: '2026-12-23T10:00:00.000Z',
    });
    expect(fresh.needed).toBe(false);

    const oldDate = shouldRemindBackup({
      lastBackupAt: '2026-11-10T10:00:00.000Z',
      completedSessions: SAMPLE_SESSIONS,
      nowIso: '2026-12-23T10:00:00.000Z',
    });
    expect(oldDate.needed).toBe(true);
    expect(oldDate.daysSinceBackup).toBeGreaterThanOrEqual(30);

    const tenSince = Array.from({ length: 10 }, (_, idx) => ({
      ...SAMPLE_SESSIONS[0],
      id: `sess-many-${idx}`,
      startedAt: `2026-12-21T${String(idx).padStart(2, '0')}:00:00.000Z`,
    }));
    const manyRes = shouldRemindBackup({
      lastBackupAt: '2026-12-20T10:00:00.000Z',
      completedSessions: tenSince,
      nowIso: '2026-12-23T10:00:00.000Z',
    });
    expect(manyRes.needed).toBe(true);
  });
});
