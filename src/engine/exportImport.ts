import {
  FullBackupSchema,
  ProgramUpdateSchema,
  type Achievement,
  type FullBackup,
  type MachineNote,
  type ProgramDay,
  type ProgramExercise,
  type ProgramUpdate,
  type TrainingProgram,
  type UserProfile,
  type WorkoutSession,
} from '../storage/schemas';
import { getDifficultyInfo, ratingToRirRpe, type EmojiRating } from './difficulty';
import { buildMonthlyReport, formatMonthTitleRu } from './monthlyReport';
import { formatWeightRu } from './numberParser';
import { GOAL_LABELS, GYM_LABELS, LEVEL_LABELS, LIMITATION_LABELS } from '../utils/labels';

const CYRILLIC_MAP: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch',
  ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

const CARDIO_NAMES: Record<string, string> = {
  treadmill: 'Беговая дорожка',
  elliptical: 'Эллиптический тренажёр',
  bike_upright: 'Велотренажёр вертикальный',
  bike_recumbent: 'Велотренажёр горизонтальный',
  stepper: 'Степпер',
  rower: 'Гребной тренажёр',
};

export function slugifyProfileName(name: string): string {
  const lowered = name.trim().toLowerCase();
  let out = '';
  for (const ch of lowered) {
    if (CYRILLIC_MAP[ch] !== undefined) out += CYRILLIC_MAP[ch];
    else if (/[a-z0-9]/.test(ch)) out += ch;
    else if (ch === ' ' || ch === '-' || ch === '_') out += '-';
  }
  const clean = out.replace(/-+/g, '-').replace(/^-|-$/g, '');
  return clean || 'profile';
}

export function makeBackupFilename(profileName: string, isoDate = new Date().toISOString()): string {
  const slug = slugifyProfileName(profileName);
  const datePart = isoDate.slice(0, 10);
  return `personal-trainer-${slug}-${datePart}.json`;
}

export function makeReportFilename(profileName: string, monthKey: string): string {
  const slug = slugifyProfileName(profileName);
  return `report-${slug}-${monthKey}.md`;
}

function makeUuid(prefix: string): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function buildFullBackup(params: {
  profile: UserProfile;
  programs: TrainingProgram[];
  sessions: WorkoutSession[];
  machineNotes: MachineNote[];
  achievements: Achievement[];
  exportedAt?: string;
}): FullBackup {
  return FullBackupSchema.parse({
    schemaVersion: 1,
    exportType: 'full_backup',
    exportedAt: params.exportedAt ?? new Date().toISOString(),
    profile: params.profile,
    programs: params.programs,
    sessions: params.sessions,
    machineNotes: params.machineNotes,
    achievements: params.achievements,
  });
}

export type ParseResult<T> =
  | { ok: true; data: T }
  | { ok: false; errorRu: string; details?: string[] };

function formatZodIssues(issues: Array<{ path: (string | number)[]; message: string }>): string[] {
  return issues.slice(0, 8).map((iss) => {
    const path = iss.path.length > 0 ? iss.path.join('.') : 'корень';
    return `${path}: ${iss.message}`;
  });
}

export function parseFullBackupJson(rawText: string): ParseResult<FullBackup> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      errorRu: 'Не удалось прочитать файл: это не корректный JSON. Проверьте, что файл не обрезан.',
    };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, errorRu: 'Ожидался JSON-объект резервной копии.' };
  }

  const record = parsed as Record<string, unknown>;
  if (record.exportType === 'program_update') {
    return {
      ok: false,
      errorRu: 'Это файл новой программы (program_update), а не полная резервная копия. Используйте кнопку «Загрузить новую программу».',
    };
  }
  if (record.exportType !== 'full_backup') {
    return {
      ok: false,
      errorRu: 'Неизвестный тип файла. Ожидается полная резервная копия (exportType: "full_backup").',
    };
  }
  if (record.schemaVersion !== 1) {
    return {
      ok: false,
      errorRu: `Неподдерживаемая версия формата (${String(record.schemaVersion)}). Поддерживается версия 1.`,
    };
  }

  const result = FullBackupSchema.safeParse(parsed);
  if (!result.success) {
    return {
      ok: false,
      errorRu: 'Структура резервной копии повреждена или неполна.',
      details: formatZodIssues(result.error.issues),
    };
  }

  return { ok: true, data: result.data };
}

export function parseProgramUpdateJson(
  rawText: string,
  validExerciseIds: Set<string>
): ParseResult<ProgramUpdate> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      errorRu: 'Не удалось прочитать файл: это не корректный JSON. Проверьте скобки и запятые.',
    };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, errorRu: 'Ожидался JSON-объект обновлённой программы.' };
  }

  const record = parsed as Record<string, unknown>;
  if (record.exportType === 'full_backup') {
    return {
      ok: false,
      errorRu: 'Это полная резервная копия (full_backup), а не файл программы. Используйте кнопку «Восстановить из копии».',
    };
  }
  if (record.exportType !== 'program_update') {
    return {
      ok: false,
      errorRu: 'Неизвестный тип файла. Ожидается обновление программы (exportType: "program_update").',
    };
  }
  if (record.schemaVersion !== 1) {
    return {
      ok: false,
      errorRu: `Неподдерживаемая версия программы (${String(record.schemaVersion)}). Поддерживается версия 1.`,
    };
  }

  const result = ProgramUpdateSchema.safeParse(parsed);
  if (!result.success) {
    return {
      ok: false,
      errorRu: 'Файл программы не прошёл проверку формата.',
      details: formatZodIssues(result.error.issues),
    };
  }

  const missingIds = new Set<string>();
  const rangeErrors: string[] = [];

  for (const day of result.data.days) {
    for (const id of day.warmupIds) {
      if (!validExerciseIds.has(id)) missingIds.add(`${day.key} (разминка): ${id}`);
    }
    for (const id of day.cooldownIds) {
      if (!validExerciseIds.has(id)) missingIds.add(`${day.key} (заминка): ${id}`);
    }
    for (const ex of day.exercises) {
      if (!validExerciseIds.has(ex.exerciseId)) {
        missingIds.add(`${day.key}: ${ex.exerciseId}`);
      }
      if (ex.repRange[0] > ex.repRange[1]) {
        rangeErrors.push(`${day.key} / ${ex.exerciseId}: минимум повторений (${ex.repRange[0]}) больше максимума (${ex.repRange[1]})`);
      }
    }
  }

  if (missingIds.size > 0) {
    return {
      ok: false,
      errorRu: 'В программе указаны упражнения, которых нет в справочнике приложения.',
      details: Array.from(missingIds).slice(0, 10),
    };
  }

  if (rangeErrors.length > 0) {
    return {
      ok: false,
      errorRu: 'Некорректный диапазон повторений в файле программы.',
      details: rangeErrors.slice(0, 8),
    };
  }

  return { ok: true, data: result.data };
}

export interface ExerciseDiffItem {
  exerciseId: string;
  nameRu: string;
  kind: 'added' | 'removed' | 'changed';
  summaryRu: string;
}

export interface DayDiff {
  dayKey: 'A' | 'B' | 'C';
  titleRu: string;
  isNewDay: boolean;
  isRemovedDay: boolean;
  exercises: ExerciseDiffItem[];
  unchangedCount: number;
  cardioChangeRu: string | null;
}

export interface ProgramDiff {
  addedCount: number;
  removedCount: number;
  changedCount: number;
  unchangedCount: number;
  days: DayDiff[];
}

function formatExercisePrescription(ex: ProgramExercise): string {
  return `${ex.targetSets}×${ex.repRange[0]}–${ex.repRange[1]}`;
}

function formatCardioShort(cardio: ProgramDay['cardio']): string {
  const name = CARDIO_NAMES[cardio.machineId] ?? cardio.machineId;
  return `${name}, ${cardio.minutes} мин`;
}

export function computeProgramDiff(
  current: TrainingProgram | null,
  incoming: ProgramUpdate,
  exerciseNames: Record<string, string>
): ProgramDiff {
  const currentByKey = new Map<string, ProgramDay>(
    (current?.days ?? []).map((d) => [d.key, d])
  );
  const incomingByKey = new Map<string, ProgramDay>(
    incoming.days.map((d) => [d.key, d])
  );
  const allKeys = Array.from(new Set([...currentByKey.keys(), ...incomingByKey.keys()])) as Array<'A' | 'B' | 'C'>;
  allKeys.sort();

  let addedCount = 0;
  let removedCount = 0;
  let changedCount = 0;
  let unchangedCount = 0;
  const days: DayDiff[] = [];

  for (const key of allKeys) {
    const oldDay = currentByKey.get(key);
    const newDay = incomingByKey.get(key);

    if (!oldDay && newDay) {
      const items: ExerciseDiffItem[] = newDay.exercises.map((ex) => {
        addedCount += 1;
        return {
          exerciseId: ex.exerciseId,
          nameRu: exerciseNames[ex.exerciseId] ?? ex.exerciseId,
          kind: 'added',
          summaryRu: formatExercisePrescription(ex),
        };
      });
      days.push({
        dayKey: key,
        titleRu: newDay.title,
        isNewDay: true,
        isRemovedDay: false,
        exercises: items,
        unchangedCount: 0,
        cardioChangeRu: `Добавлено: ${formatCardioShort(newDay.cardio)}`,
      });
      continue;
    }

    if (oldDay && !newDay) {
      const items: ExerciseDiffItem[] = oldDay.exercises.map((ex) => {
        removedCount += 1;
        return {
          exerciseId: ex.exerciseId,
          nameRu: exerciseNames[ex.exerciseId] ?? ex.exerciseId,
          kind: 'removed',
          summaryRu: formatExercisePrescription(ex),
        };
      });
      days.push({
        dayKey: key,
        titleRu: oldDay.title,
        isNewDay: false,
        isRemovedDay: true,
        exercises: items,
        unchangedCount: 0,
        cardioChangeRu: `Убрано: ${formatCardioShort(oldDay.cardio)}`,
      });
      continue;
    }

    if (!oldDay || !newDay) continue;

    const oldMap = new Map<string, ProgramExercise>(oldDay.exercises.map((e) => [e.exerciseId, e]));
    const newMap = new Map<string, ProgramExercise>(newDay.exercises.map((e) => [e.exerciseId, e]));
    const items: ExerciseDiffItem[] = [];
    let dayUnchanged = 0;

    for (const ex of newDay.exercises) {
      const prev = oldMap.get(ex.exerciseId);
      const nameRu = exerciseNames[ex.exerciseId] ?? ex.exerciseId;
      if (!prev) {
        addedCount += 1;
        items.push({
          exerciseId: ex.exerciseId,
          nameRu,
          kind: 'added',
          summaryRu: formatExercisePrescription(ex),
        });
      } else {
        const changes: string[] = [];
        if (prev.targetSets !== ex.targetSets || prev.repRange[0] !== ex.repRange[0] || prev.repRange[1] !== ex.repRange[1]) {
          changes.push(`${formatExercisePrescription(prev)} → ${formatExercisePrescription(ex)}`);
        }
        if (prev.progressionRule !== ex.progressionRule) {
          changes.push(`правило: ${prev.progressionRule} → ${ex.progressionRule}`);
        }
        if ((prev.notes ?? '') !== (ex.notes ?? '') && ex.notes) {
          changes.push('обновлена заметка');
        }
        if (changes.length > 0) {
          changedCount += 1;
          items.push({
            exerciseId: ex.exerciseId,
            nameRu,
            kind: 'changed',
            summaryRu: changes.join(', '),
          });
        } else {
          dayUnchanged += 1;
          unchangedCount += 1;
        }
      }
    }

    for (const prev of oldDay.exercises) {
      if (!newMap.has(prev.exerciseId)) {
        removedCount += 1;
        items.push({
          exerciseId: prev.exerciseId,
          nameRu: exerciseNames[prev.exerciseId] ?? prev.exerciseId,
          kind: 'removed',
          summaryRu: formatExercisePrescription(prev),
        });
      }
    }

    let cardioChangeRu: string | null = null;
    if (
      oldDay.cardio.machineId !== newDay.cardio.machineId ||
      oldDay.cardio.minutes !== newDay.cardio.minutes
    ) {
      cardioChangeRu = `${formatCardioShort(oldDay.cardio)} → ${formatCardioShort(newDay.cardio)}`;
    }

    days.push({
      dayKey: key,
      titleRu: newDay.title,
      isNewDay: false,
      isRemovedDay: false,
      exercises: items,
      unchangedCount: dayUnchanged,
      cardioChangeRu,
    });
  }

  return { addedCount, removedCount, changedCount, unchangedCount, days };
}

export function remapBackupAsNewProfile(
  backup: FullBackup,
  targetProfileId?: string
): {
  profile: UserProfile;
  programs: TrainingProgram[];
  sessions: WorkoutSession[];
  machineNotes: MachineNote[];
  achievements: Achievement[];
} {
  const newProfileId = targetProfileId ?? makeUuid('profile');
  const programIdMap = new Map<string, string>();

  const programs: TrainingProgram[] = backup.programs.map((prog) => {
    const newId = targetProfileId ? prog.id : makeUuid('prog');
    programIdMap.set(prog.id, newId);
    return {
      ...prog,
      id: newId,
      profileId: newProfileId,
    };
  });

  const activeProgId =
    programIdMap.get(backup.profile.activeProgramId) ??
    programs.find((p) => p.status === 'active')?.id ??
    programs[0]?.id ??
    backup.profile.activeProgramId;

  const profile: UserProfile = {
    ...backup.profile,
    id: newProfileId,
    activeProgramId: activeProgId,
  };

  const sessionIdMap = new Map<string, string>();
  const sessions: WorkoutSession[] = backup.sessions.map((sess) => {
    const newSessId = targetProfileId ? sess.id : makeUuid('sess');
    sessionIdMap.set(sess.id, newSessId);
    return {
      ...sess,
      id: newSessId,
      profileId: newProfileId,
      programId: programIdMap.get(sess.programId) ?? sess.programId,
    };
  });

  const machineNotes: MachineNote[] = backup.machineNotes.map((n) => ({
    ...n,
    profileId: newProfileId,
  }));

  const achievements: Achievement[] = backup.achievements.map((a) => ({
    ...a,
    profileId: newProfileId,
    ...(a.workoutId ? { workoutId: sessionIdMap.get(a.workoutId) ?? a.workoutId } : {}),
  }));

  return { profile, programs, sessions, machineNotes, achievements };
}

export function shouldRemindBackup(params: {
  lastBackupAt?: string;
  completedSessions: WorkoutSession[];
  nowIso?: string;
}): { needed: boolean; reasonRu: string | null; daysSinceBackup: number | null } {
  const { lastBackupAt, completedSessions, nowIso = new Date().toISOString() } = params;
  const completed = completedSessions.filter((s) => s.status === 'completed');

  if (!lastBackupAt) {
    if (completed.length >= 10) {
      return {
        needed: true,
        reasonRu: `Выполнено ${completed.length} тренировок, а резервная копия ещё не сохранялась.`,
        daysSinceBackup: null,
      };
    }
    if (completed.length >= 3) {
      return {
        needed: true,
        reasonRu: 'Есть первые результаты — стоит сохранить первую резервную копию в «Файлы» / iCloud.',
        daysSinceBackup: null,
      };
    }
    return { needed: false, reasonRu: null, daysSinceBackup: null };
  }

  const nowMs = Date.parse(nowIso);
  const lastMs = Date.parse(lastBackupAt);
  const daysSince = Number.isFinite(nowMs - lastMs)
    ? Math.max(0, Math.floor((nowMs - lastMs) / 86_400_000))
    : 0;

  const sessionsSince = completed.filter((s) => s.startedAt > lastBackupAt).length;

  if (daysSince >= 30) {
    return {
      needed: true,
      reasonRu: `С последней резервной копии прошло ${daysSince} дн. Рекомендуем сохранить свежий файл .json.`,
      daysSinceBackup: daysSince,
    };
  }

  if (sessionsSince >= 10) {
    return {
      needed: true,
      reasonRu: `После последней копии добавилось ${sessionsSince} тренировок — пора обновить резервный файл.`,
      daysSinceBackup: daysSince,
    };
  }

  return { needed: false, reasonRu: null, daysSinceBackup: daysSince };
}

export interface CatalogIdGroups {
  warmup: string[];
  strength: string[];
  core: string[];
  cardio: string[];
  cooldown: string[];
}

export function buildAiMonthlyMarkdown(params: {
  profile: UserProfile;
  activeProgram: TrainingProgram | null;
  monthKey: string;
  completedSessions: WorkoutSession[];
  machineNotes: Record<string, MachineNote>;
  achievements: Achievement[];
  exerciseNames: Record<string, string>;
  catalogIdGroups: CatalogIdGroups;
}): string {
  const {
    profile,
    activeProgram,
    monthKey,
    completedSessions,
    machineNotes,
    achievements,
    exerciseNames,
    catalogIdGroups,
  } = params;

  const report = buildMonthlyReport({
    monthKey,
    completedSessions,
    achievements,
    exerciseNames,
  });

  const inMonth = completedSessions
    .filter((s) => s.status === 'completed' && s.startedAt.startsWith(monthKey))
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));

  const limitationsText = profile.limitations
    .map((l) => LIMITATION_LABELS[l] ?? l)
    .join(', ');
  const plannedMonthSessions = profile.frequencyPerWeek * 4;
  const sexLabel = profile.sex === 'female' ? 'женский' : 'мужской';

  // Сбор данных по каждому упражнению за месяц
  type ExStat = {
    firstWeight: number;
    firstReps: number;
    lastWeight: number;
    lastReps: number;
    appearances: number;
    ratings: EmojiRating[];
    note: string;
  };
  const exStats = new Map<string, ExStat>();

  for (const s of inMonth) {
    for (const ex of s.exercises) {
      const done = ex.sets.filter((st) => st.completed && st.reps > 0);
      if (done.length === 0 && ex.emojiRating === undefined) continue;
      const bestW = done.length > 0 ? Math.max(...done.map((st) => st.weightKg)) : 0;
      const bestR =
        done.length > 0
          ? Math.max(...done.filter((st) => st.weightKg === bestW).map((st) => st.reps))
          : 0;

      const existing = exStats.get(ex.exerciseId);
      if (!existing) {
        exStats.set(ex.exerciseId, {
          firstWeight: bestW,
          firstReps: bestR,
          lastWeight: bestW,
          lastReps: bestR,
          appearances: done.length > 0 ? 1 : 0,
          ratings: ex.emojiRating ? [ex.emojiRating] : [],
          note: machineNotes[ex.exerciseId]?.note ?? '',
        });
      } else {
        if (done.length > 0) {
          existing.lastWeight = bestW;
          existing.lastReps = bestR;
          existing.appearances += 1;
        }
        if (ex.emojiRating) existing.ratings.push(ex.emojiRating);
      }
    }
  }

  const exerciseRows: string[] = [];
  const autoConclusions: string[] = [];

  for (const [exerciseId, st] of exStats.entries()) {
    const name = exerciseNames[exerciseId] ?? exerciseId;
    const lastStr = `${formatWeightRu(st.lastWeight)} кг × ${st.lastReps}`;
    const deltaKg = Math.round((st.lastWeight - st.firstWeight) * 100) / 100;
    let trendStr = '1 запись';
    let statusStr = 'база';

    if (st.appearances >= 2) {
      if (deltaKg > 0) {
        trendStr = `${formatWeightRu(st.firstWeight)} → ${formatWeightRu(st.lastWeight)} кг (+${formatWeightRu(deltaKg)})`;
        statusStr = 'рост';
      } else if (deltaKg < 0) {
        trendStr = `${formatWeightRu(st.firstWeight)} → ${formatWeightRu(st.lastWeight)} кг (${formatWeightRu(deltaKg)})`;
        statusStr = 'снижение';
      } else if (st.lastReps > st.firstReps) {
        trendStr = `${st.firstReps} → ${st.lastReps} повт.`;
        statusStr = 'рост повт.';
      } else {
        trendStr = 'без изменений';
        statusStr = 'плато';
      }
    }

    let ratingStr = '—';
    let avgRating: number | null = null;
    if (st.ratings.length > 0) {
      avgRating = Math.round((st.ratings.reduce((a, b) => a + b, 0) / st.ratings.length) * 10) / 10;
      const rounded = Math.min(5, Math.max(1, Math.round(avgRating))) as EmojiRating;
      const info = getDifficultyInfo(rounded);
      const rir = ratingToRirRpe(rounded);
      ratingStr = `${info.emoji} ${avgRating} (RIR ~${rir.rirLabel})`;
      if (avgRating >= 4.0) {
        statusStr = 'тяжело';
        autoConclusions.push(`- **${name}** (${exerciseId}): средняя сложность высокая (${avgRating}/5) — вес лучше удержать или облегчить.`);
      } else if (avgRating <= 2.0 && st.appearances >= 2) {
        autoConclusions.push(`- **${name}** (${exerciseId}): легко (${avgRating}/5) — можно плавно прибавить повторения или шаг веса.`);
      } else if (statusStr === 'плато' && st.appearances >= 3) {
        autoConclusions.push(`- **${name}** (${exerciseId}): плато (${st.appearances} сессии без роста) — рассмотрите замену или другой диапазон повторений.`);
      }
    }

    const noteCell = st.note ? st.note.replace(/\|/g, '/') : '—';
    exerciseRows.push(`| ${name} (\`${exerciseId}\`) | ${lastStr} | ${trendStr} | ${ratingStr} | ${statusStr} · ${noteCell} |`);
  }

  // Кардио
  type CardioAgg = {
    sessions: number;
    totalMin: number;
    maxSpeed: number;
    maxIncline: number;
    totalDist: number;
    ratings: EmojiRating[];
  };
  const cardioAgg = new Map<string, CardioAgg>();
  for (const s of inMonth) {
    if (!s.cardio || s.cardio.minutes <= 0) continue;
    const c = s.cardio;
    const prev = cardioAgg.get(c.machineId) ?? {
      sessions: 0,
      totalMin: 0,
      maxSpeed: 0,
      maxIncline: 0,
      totalDist: 0,
      ratings: [],
    };
    prev.sessions += 1;
    prev.totalMin += c.minutes;
    prev.maxSpeed = Math.max(prev.maxSpeed, c.speedKmh ?? 0);
    prev.maxIncline = Math.max(prev.maxIncline, c.inclinePct ?? 0);
    prev.totalDist += c.distanceKm ?? 0;
    if (c.emojiRating) prev.ratings.push(c.emojiRating);
    cardioAgg.set(c.machineId, prev);
  }

  const cardioRows: string[] = [];
  for (const [machineId, agg] of cardioAgg.entries()) {
    const avgMin = Math.round(agg.totalMin / agg.sessions);
    const details: string[] = [];
    if (agg.maxSpeed > 0) details.push(`до ${formatWeightRu(agg.maxSpeed)} км/ч`);
    if (agg.maxIncline > 0) details.push(`наклон до ${agg.maxIncline}%`);
    if (agg.totalDist > 0) details.push(`всего ${formatWeightRu(Math.round(agg.totalDist * 10) / 10)} км`);
    const avgR =
      agg.ratings.length > 0
        ? `${Math.round((agg.ratings.reduce((a, b) => a + b, 0) / agg.ratings.length) * 10) / 10}/5`
        : '—';
    cardioRows.push(
      `| ${CARDIO_NAMES[machineId] ?? machineId} (\`${machineId}\`) | ${agg.sessions} | ${agg.totalMin} мин (ср. ${avgMin}) | ${details.join(', ') || '—'} | ${avgR} |`
    );
  }

  const nextMonthNum = (activeProgram?.monthNumber ?? 1) + 1;
  const lines: string[] = [
    `# Отчёт тренировок для ИИ — ${formatMonthTitleRu(monthKey)}`,
    '',
    '## 1. Паспорт профиля',
    `- **Имя (без личных данных):** ${profile.name}`,
    `- **Пол / возраст:** ${sexLabel}, ${profile.age} лет`,
    `- **Уровень:** ${LEVEL_LABELS[profile.level].title}`,
    `- **Цель:** ${GOAL_LABELS[profile.goal]}`,
    `- **Ограничения:** ${limitationsText}${profile.limitationNote ? ` (${profile.limitationNote})` : ''}`,
    `- **График:** ${profile.frequencyPerWeek} раза/нед., ~${profile.sessionMinutes} мин`,
    `- **Зал:** ${GYM_LABELS[profile.gymPreset].title}`,
    `- **Текущая программа:** ${activeProgram ? `${activeProgram.title} (месяц ${activeProgram.monthNumber}, фаза ${activeProgram.phase})` : 'не задана'}`,
    '',
    '## 2. Сводка месяца',
    `- **Тренировок выполнено:** ${report.workoutsCount} (ориентир плана: ~${plannedMonthSessions})`,
    `- **Общее время:** ${report.totalMinutes} мин (в среднем ${report.avgMinutes} мин)`,
    `- **Рабочих подходов:** ${report.totalSets}`,
    `- **Тоннаж:** ${report.totalTonnageKg} кг${report.tonnageComparisonRu ? ` (${report.tonnageComparisonRu})` : ''}`,
    `- **Самочувствие на старте:** есть силы — ${report.readinessCounts.great}, нормально — ${report.readinessCounts.ok}, усталость — ${report.readinessCounts.tired}`,
    `- **Средняя сложность по смайликам:** ${report.avgEmojiRating !== null ? `${report.avgEmojiRating}/5` : '—'}`,
    `- **Новых значков за месяц:** ${report.badgesUnlocked.length}`,
    '',
    '## 3. Упражнения',
    '| Упражнение | Посл. вес × повт. | Тренд (за месяц) | Ср. смайлик (RIR) | Статус и заметка |',
    '|---|---|---|---|---|',
    ...(exerciseRows.length > 0 ? exerciseRows : ['| Нет завершённых упражнений за этот месяц | — | — | — | — |']),
    '',
    '## 4. Кардио',
    '| Тренажёр | Сессий | Время | Показатели | Ср. сложность |',
    '|---|---|---|---|---|',
    ...(cardioRows.length > 0 ? cardioRows : ['| Кардио не фиксировалось | — | — | — | — |']),
    '',
    '## 5. Авто-выводы движка',
    `- ${report.nextMonthFocusRu}`,
    ...(autoConclusions.length > 0 ? autoConclusions : ['- Явных перегрузок или длительного плато не выявлено.']),
    '',
    '---',
    '',
    '## 6. Готовый промпт для ИИ (скопируйте целиком с текстом выше)',
    '',
    `Проанализируй мой отчёт тренировок за ${formatMonthTitleRu(monthKey)} выше. Учитывай возраст, уровень, ограничения и среднюю сложность по смайликам (1 = очень легко / RIR 4+, 3 = в самый раз / RIR 2, 5 = очень тяжело / RIR 0).`,
    '',
    '1. Кратко оцени прогресс (3–5 пунктов, нейтральным по полу тоном).',
    `2. Сформируй обновлённую программу на **Месяц ${nextMonthNum}** (ротация А–Б–В) строго в формате JSON \`program_update\` v1, чтобы загрузить её обратно в приложение без потери истории.`,
    '',
    '### Требования к JSON:',
    '- `schemaVersion`: `1`',
    '- `exportType`: `"program_update"`',
    `- \`monthNumber\`: \`${nextMonthNum}\``,
    '- `phase`: одно из `"adaptation" | "base" | "consolidation" | "progression" | "custom"`',
    '- `weeksPlanned`: число недель (обычно `4`)',
    '- `deloadWeek`: номер разгрузочной недели (обычно `4`)',
    '- `days`: массив из 3 дней с ключами `"A"`, `"B"`, `"C"`, в каждом: `title`, `warmupIds`, `exercises` (`exerciseId`, `targetSets`, `repRange: [min, max]`, `restHint`, `targetRir`, `progressionRule: "double_progression" | "hold" | "light_return"`, `notes`), `cardio` (`machineId`, `minutes`, `speedKmh?`, `inclinePct?`, `level?`, `hint?`), `cooldownIds`.',
    '- Используй **ТОЛЬКО** перечисленные ниже допустимые `exerciseId` (не придумывай новые!).',
    '',
    '### Допустимые `exerciseId` из справочника приложения:',
    `- **Разминка (\`warmupIds\`):** ${catalogIdGroups.warmup.join(', ')}`,
    `- **Силовые (\`exercises\`):** ${catalogIdGroups.strength.join(', ')}`,
    `- **Кор / осанка (\`exercises\`):** ${catalogIdGroups.core.join(', ')}`,
    `- **Кардио (\`cardio.machineId\`):** ${catalogIdGroups.cardio.join(', ')}`,
    `- **Заминка (\`cooldownIds\`):** ${catalogIdGroups.cooldown.join(', ')}`,
    '',
  ];

  return lines.join('\n');
}

export async function shareOrDownloadFile(
  filename: string,
  content: string,
  mimeType: string
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (typeof navigator !== 'undefined' && typeof File !== 'undefined' && navigator.share) {
    const file = new File([content], filename, { type: mimeType });
    const canShareFiles =
      typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;
    if (canShareFiles) {
      try {
        await navigator.share({ files: [file], title: filename });
        return 'shared';
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return 'cancelled';
        }
        // Fallback to download below
      }
    }
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
