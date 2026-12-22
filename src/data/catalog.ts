import exercisesRaw from './exercises.json';
import templatesRaw from './templates.json';
import type { ExerciseCatalog, ExerciseDefinition, TemplatesCatalog } from '../storage/exerciseSchema';

export const EXERCISE_CATALOG = exercisesRaw as ExerciseCatalog;
export const TEMPLATES_CATALOG = templatesRaw as TemplatesCatalog;

const BY_ID = new Map<string, ExerciseDefinition>(
  EXERCISE_CATALOG.exercises.map((ex) => [ex.id, ex])
);

export const VALID_EXERCISE_ID_SET = new Set<string>(BY_ID.keys());

export function getExerciseNameMap(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const ex of EXERCISE_CATALOG.exercises) {
    map[ex.id] = ex.nameRu;
  }
  return map;
}

export function getCatalogIdGroups(): {
  warmup: string[];
  strength: string[];
  core: string[];
  cardio: string[];
  cooldown: string[];
} {
  const warmup: string[] = [];
  const strength: string[] = [];
  const core: string[] = [];
  const cooldown: string[] = [];
  for (const ex of EXERCISE_CATALOG.exercises) {
    if (ex.category === 'warmup') warmup.push(ex.id);
    else if (ex.category === 'strength') strength.push(ex.id);
    else if (ex.category === 'core') core.push(ex.id);
    else if (ex.category === 'cooldown') cooldown.push(ex.id);
  }
  // Для поля cardio.machineId используются фиксированные ключи схемы ProgramDaySchema
  const cardio = ['treadmill', 'elliptical', 'bike_upright', 'bike_recumbent', 'stepper', 'rower'];
  return { warmup, strength, core, cardio, cooldown };
}

export function getExerciseById(id: string): ExerciseDefinition | undefined {
  return BY_ID.get(id);
}

export function getSwapCandidates(exerciseId: string): ExerciseDefinition[] {
  const current = BY_ID.get(exerciseId);
  if (!current) return [];
  return EXERCISE_CATALOG.exercises.filter(
    (ex) => ex.swapGroupId === current.swapGroupId && ex.id !== current.id
  );
}

export function getExerciseMediaUrl(relPath: string): string {
  const base = import.meta.env.BASE_URL || './';
  return `${base}${relPath.replace(/^\/+/, '')}`;
}

export const CATEGORY_LABELS: Record<ExerciseDefinition['category'], string> = {
  warmup: 'Разминка',
  strength: 'Силовая',
  core: 'Кор / осанка',
  cardio: 'Кардио',
  cooldown: 'Заминка',
};

export const DIFFICULTY_LABELS: Record<ExerciseDefinition['difficulty'], string> = {
  easy: 'Лёгкий',
  medium: 'Средний',
  hard: 'Тяжёлый',
};

export const EQUIPMENT_LABELS: Record<ExerciseDefinition['equipment'], string> = {
  technogym_machine: 'Тренажёр Technogym',
  cable: 'Блочный тренажёр',
  leverage: 'Рычажный / Смит',
  dumbbell: 'Гантели',
  barbell: 'Штанга',
  bodyweight: 'Собственный вес',
  bench: 'Скамья / опора',
  cardio_machine: 'Кардиотренажёр',
};
