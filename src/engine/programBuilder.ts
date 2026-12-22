import type { TrainingProgram, UserProfile } from '../storage/schemas';

type Limitation = UserProfile['limitations'][number];

interface ExerciseSlot {
  exerciseId: string;
  targetSets: number;
  repRange: [number, number];
  restHint: string;
  targetRir: number;
  progressionRule: 'double_progression' | 'hold' | 'light_return';
  notes?: string;
  contraindications?: Limitation[];
  fallbackId?: string;
}

const DEFAULT_WARMUP_IDS = ['warmup_cardio_easy', 'warmup_thoracic_open', 'warmup_hip_mobility', 'warmup_glute_bridge'];
const DEFAULT_COOLDOWN_IDS = ['cooldown_chest', 'cooldown_hip_flexor', 'cooldown_hamstring', 'cooldown_breathing'];

function pickSafeExercise(slot: ExerciseSlot, limitations: Limitation[]): string {
  if (!slot.contraindications || !slot.fallbackId) return slot.exerciseId;
  const conflict = slot.contraindications.some((c) => limitations.includes(c));
  return conflict ? slot.fallbackId : slot.exerciseId;
}

function getLevelParams(level: UserProfile['level'], sessionMinutes: UserProfile['sessionMinutes']) {
  if (level === 'zero') {
    return {
      setsMain: 2,
      setsAccessory: 2,
      repRange: [12, 15] as [number, number],
      targetRir: 3,
      deloadWeek: 4,
      cardioMinutes: sessionMinutes >= 80 ? 20 : sessionMinutes >= 60 ? 15 : 10,
      restHint: '1–2 мин по самочувствию',
    };
  }
  if (level === 'beginner') {
    return {
      setsMain: 3,
      setsAccessory: 2,
      repRange: [10, 12] as [number, number],
      targetRir: 2,
      deloadWeek: 5,
      cardioMinutes: sessionMinutes >= 80 ? 18 : sessionMinutes >= 60 ? 15 : 10,
      restHint: '1,5–2 мин по самочувствию',
    };
  }
  return {
    setsMain: 3,
    setsAccessory: 3,
    repRange: [8, 12] as [number, number],
    targetRir: 2,
    deloadWeek: 5,
    cardioMinutes: sessionMinutes >= 80 ? 15 : 12,
    restHint: '1,5–2,5 мин по самочувствию',
  };
}

/**
 * Собирает безопасный стартовый шаблон на 1-й месяц (ротация А–Б–В) по анкете профиля.
 * На Этапе 3А подключается к полному каталогу exercises.json с проверкой всех ID.
 */
export function buildStarterProgram(
  profile: Pick<
    UserProfile,
    'id' | 'level' | 'goal' | 'limitations' | 'frequencyPerWeek' | 'sessionMinutes' | 'gymPreset'
  >,
  programId: string,
  nowIso: string
): TrainingProgram {
  const p = getLevelParams(profile.level, profile.sessionMinutes);
  const cardioMachine =
    profile.limitations.includes('knees') || profile.level === 'zero'
      ? 'elliptical'
      : 'treadmill';
  const cardioHint =
    profile.goal === 'weight_loss_habit'
      ? 'Ровный комфортный темп: можно говорить короткими фразами'
      : 'Спокойное восстановительное кардио';

  const useMachinesFirst = profile.level === 'zero' || profile.gymPreset === 'ddx_technogym';
  const isDumbbellsOnly = profile.gymPreset === 'dumbbells_only';

  const dayASlots: ExerciseSlot[] = [
    {
      exerciseId: isDumbbellsOnly ? 'goblet_squat_dumbbell' : 'leg_press_machine',
      fallbackId: 'glute_bridge_bodyweight',
      contraindications: ['knees'],
      targetSets: p.setsMain,
      repRange: p.repRange,
      restHint: p.restHint,
      targetRir: p.targetRir,
      progressionRule: 'double_progression',
    },
    {
      exerciseId: isDumbbellsOnly ? 'dumbbell_row_supported' : 'lat_pulldown_machine',
      fallbackId: 'seated_cable_row',
      contraindications: ['shoulders'],
      targetSets: p.setsMain,
      repRange: p.repRange,
      restHint: p.restHint,
      targetRir: p.targetRir,
      progressionRule: 'double_progression',
    },
    {
      exerciseId: isDumbbellsOnly ? 'dumbbell_chest_press' : useMachinesFirst ? 'chest_press_machine' : 'dumbbell_chest_press',
      fallbackId: 'chest_press_machine',
      contraindications: ['shoulders'],
      targetSets: p.setsMain,
      repRange: p.repRange,
      restHint: p.restHint,
      targetRir: p.targetRir,
      progressionRule: 'double_progression',
    },
    {
      exerciseId: isDumbbellsOnly ? 'romanian_deadlift_dumbbell' : 'seated_leg_curl_machine',
      targetSets: p.setsAccessory,
      repRange: [12, 15],
      restHint: '1–1,5 мин по самочувствию',
      targetRir: p.targetRir,
      progressionRule: 'double_progression',
    },
    {
      exerciseId: isDumbbellsOnly ? 'glute_bridge_bodyweight' : 'hip_abduction_machine',
      targetSets: p.setsAccessory,
      repRange: [12, 15],
      restHint: '1 мин по самочувствию',
      targetRir: p.targetRir,
      progressionRule: 'double_progression',
    },
    {
      exerciseId: profile.level === 'intermediate' ? 'plank_classic' : 'dead_bug',
      targetSets: p.setsAccessory,
      repRange: [10, 12],
      restHint: '1 мин по самочувствию',
      targetRir: 3,
      progressionRule: 'double_progression',
    },
  ];

  const dayBSlots: ExerciseSlot[] = [
    {
      exerciseId: isDumbbellsOnly ? 'glute_bridge_bodyweight' : 'hip_thrust_machine',
      targetSets: p.setsMain,
      repRange: p.repRange,
      restHint: p.restHint,
      targetRir: p.targetRir,
      progressionRule: 'double_progression',
    },
    {
      exerciseId: isDumbbellsOnly ? 'dumbbell_row_supported' : 'seated_cable_row',
      fallbackId: 'leverage_row_supported',
      contraindications: ['back'],
      targetSets: p.setsMain,
      repRange: p.repRange,
      restHint: p.restHint,
      targetRir: p.targetRir,
      progressionRule: 'double_progression',
    },
    {
      exerciseId: isDumbbellsOnly ? 'dumbbell_lateral_raise' : 'shoulder_press_machine',
      fallbackId: 'dumbbell_lateral_raise',
      contraindications: ['shoulders', 'neck'],
      targetSets: p.setsAccessory,
      repRange: [12, 15],
      restHint: '1–1,5 мин по самочувствию',
      targetRir: p.targetRir,
      progressionRule: 'double_progression',
    },
    {
      exerciseId: isDumbbellsOnly ? 'reverse_lunge_supported' : 'leg_extension_machine',
      fallbackId: 'glute_bridge_bodyweight',
      contraindications: ['knees'],
      targetSets: p.setsAccessory,
      repRange: [12, 15],
      restHint: '1–1,5 мин по самочувствию',
      targetRir: p.targetRir,
      progressionRule: 'double_progression',
    },
    {
      exerciseId: isDumbbellsOnly ? 'clamshell_bodyweight' : 'hip_adduction_machine',
      targetSets: p.setsAccessory,
      repRange: [12, 15],
      restHint: '1 мин по самочувствию',
      targetRir: p.targetRir,
      progressionRule: 'double_progression',
    },
    {
      exerciseId: 'bird_dog',
      targetSets: p.setsAccessory,
      repRange: [10, 12],
      restHint: '1 мин по самочувствию',
      targetRir: 3,
      progressionRule: 'double_progression',
    },
  ];

  const dayCSlots: ExerciseSlot[] = [
    {
      exerciseId: 'goblet_squat_dumbbell',
      fallbackId: 'leg_press_machine',
      contraindications: ['knees'],
      targetSets: p.setsMain,
      repRange: p.repRange,
      restHint: p.restHint,
      targetRir: p.targetRir,
      progressionRule: 'double_progression',
    },
    {
      exerciseId: isDumbbellsOnly ? 'dumbbell_row_supported' : 'leverage_row_supported',
      targetSets: p.setsMain,
      repRange: p.repRange,
      restHint: p.restHint,
      targetRir: p.targetRir,
      progressionRule: 'double_progression',
    },
    {
      exerciseId: isDumbbellsOnly ? 'dumbbell_fly' : 'pec_deck_machine',
      fallbackId: 'chest_press_machine',
      contraindications: ['shoulders'],
      targetSets: p.setsAccessory,
      repRange: [12, 15],
      restHint: '1–1,5 мин по самочувствию',
      targetRir: p.targetRir,
      progressionRule: 'double_progression',
    },
    {
      exerciseId: isDumbbellsOnly ? 'romanian_deadlift_dumbbell' : 'back_extension_gentle',
      fallbackId: 'bird_dog',
      contraindications: ['back'],
      targetSets: p.setsAccessory,
      repRange: [12, 15],
      restHint: '1–1,5 мин по самочувствию',
      targetRir: 3,
      progressionRule: 'double_progression',
    },
    {
      exerciseId: isDumbbellsOnly ? 'dumbbell_biceps_curl' : 'triceps_pushdown_cable',
      targetSets: p.setsAccessory,
      repRange: [12, 15],
      restHint: '1 мин по самочувствию',
      targetRir: p.targetRir,
      progressionRule: 'double_progression',
    },
    {
      exerciseId: isDumbbellsOnly ? 'dead_bug' : 'abs_crunch_machine',
      fallbackId: 'dead_bug',
      contraindications: ['back'],
      targetSets: p.setsAccessory,
      repRange: [12, 15],
      restHint: '1 мин по самочувствию',
      targetRir: 3,
      progressionRule: 'double_progression',
    },
  ];

  const toProgramExercises = (slots: ExerciseSlot[]) =>
    slots.map((s) => ({
      exerciseId: pickSafeExercise(s, profile.limitations),
      targetSets: s.targetSets,
      repRange: s.repRange,
      restHint: s.restHint,
      targetRir: s.targetRir,
      progressionRule: s.progressionRule,
      ...(s.notes ? { notes: s.notes } : {}),
    }));

  return {
    id: programId,
    profileId: profile.id,
    title:
      profile.level === 'zero'
        ? 'Месяц 1 — Адаптация и привычка'
        : profile.level === 'beginner'
          ? 'Месяц 1 — Уверенная база'
          : 'Месяц 1 — Возвращение и тонус',
    monthNumber: 1,
    phase: profile.level === 'zero' ? 'adaptation' : 'base',
    weeksPlanned: profile.level === 'zero' ? 4 : 5,
    deloadWeek: p.deloadWeek,
    source: 'builtin',
    status: 'active',
    createdAt: nowIso,
    days: [
      {
        key: 'A',
        title: 'Тренировка А — Всё тело (ноги и тяга)',
        warmupIds: DEFAULT_WARMUP_IDS,
        exercises: toProgramExercises(dayASlots),
        cardio: { machineId: cardioMachine, minutes: p.cardioMinutes, hint: cardioHint },
        cooldownIds: DEFAULT_COOLDOWN_IDS,
      },
      {
        key: 'B',
        title: 'Тренировка Б — Всё тело (ягодицы и спина)',
        warmupIds: DEFAULT_WARMUP_IDS,
        exercises: toProgramExercises(dayBSlots),
        cardio: {
          machineId: profile.limitations.includes('knees') ? 'bike_recumbent' : 'treadmill',
          minutes: p.cardioMinutes,
          inclinePct: profile.limitations.includes('knees') ? undefined : 2,
          hint: cardioHint,
        },
        cooldownIds: DEFAULT_COOLDOWN_IDS,
      },
      {
        key: 'C',
        title: 'Тренировка В — Баланс, осанка и всё тело',
        warmupIds: DEFAULT_WARMUP_IDS,
        exercises: toProgramExercises(dayCSlots),
        cardio: { machineId: 'elliptical', minutes: p.cardioMinutes, hint: cardioHint },
        cooldownIds: DEFAULT_COOLDOWN_IDS,
      },
    ],
  };
}
