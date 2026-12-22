import { getDB } from './db';
import {
  buildFullBackup,
  remapBackupAsNewProfile,
} from '../engine/exportImport';
import {
  TrainingProgramSchema,
  UserProfileSchema,
  type FullBackup,
  type ProgramUpdate,
  type TrainingProgram,
  type UserProfile,
} from './schemas';

const ACTIVE_PROFILE_META_KEY = 'activeProfileId';

function makeProgramId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `prog-${crypto.randomUUID()}`;
  }
  return `prog-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function exportProfileBackupData(profileId: string): Promise<FullBackup> {
  const db = await getDB();
  const profile = await db.get('profiles', profileId);
  if (!profile) {
    throw new Error('Профиль не найден в локальной базе.');
  }

  const [programs, sessions, machineNotes, achievements] = await Promise.all([
    db.getAllFromIndex('programs', 'by-profile', profileId),
    db.getAllFromIndex('workoutSessions', 'by-profile', profileId),
    db.getAllFromIndex('machineNotes', 'by-profile', profileId),
    db.getAllFromIndex('achievements', 'by-profile', profileId),
  ]);

  return buildFullBackup({
    profile,
    programs,
    sessions,
    machineNotes,
    achievements,
  });
}

export async function markProfileBackupCompleted(
  profileId: string,
  isoDate = new Date().toISOString()
): Promise<UserProfile | null> {
  const db = await getDB();
  const current = await db.get('profiles', profileId);
  if (!current) return null;

  const updated = UserProfileSchema.parse({
    ...current,
    settings: {
      ...current.settings,
      lastBackupAt: isoDate,
    },
  });
  await db.put('profiles', updated);
  return updated;
}

export async function restoreBackupAsNewProfile(
  backup: FullBackup
): Promise<{ profile: UserProfile; program: TrainingProgram | null }> {
  const remapped = remapBackupAsNewProfile(backup);
  const db = await getDB();
  const tx = db.transaction(
    ['profiles', 'programs', 'workoutSessions', 'machineNotes', 'achievements', 'meta'],
    'readwrite'
  );

  await tx.objectStore('profiles').put(remapped.profile);
  for (const p of remapped.programs) await tx.objectStore('programs').put(p);
  for (const s of remapped.sessions) await tx.objectStore('workoutSessions').put(s);
  for (const n of remapped.machineNotes) await tx.objectStore('machineNotes').put(n);
  for (const a of remapped.achievements) await tx.objectStore('achievements').put(a);
  await tx.objectStore('meta').put({ key: ACTIVE_PROFILE_META_KEY, value: remapped.profile.id });
  await tx.done;

  const active =
    remapped.programs.find((p) => p.id === remapped.profile.activeProgramId) ??
    remapped.programs.find((p) => p.status === 'active') ??
    remapped.programs[0] ??
    null;

  return { profile: remapped.profile, program: active };
}

export async function overwriteProfileFromBackup(
  targetProfileId: string,
  backup: FullBackup
): Promise<{ profile: UserProfile; program: TrainingProgram | null }> {
  const remapped = remapBackupAsNewProfile(backup, targetProfileId);
  const db = await getDB();
  const tx = db.transaction(
    ['profiles', 'programs', 'workoutSessions', 'machineNotes', 'achievements', 'meta'],
    'readwrite'
  );

  // Очищаем только записи выбранного профиля, остальные профили не затрагиваются
  const progKeys = await tx.objectStore('programs').index('by-profile').getAllKeys(targetProfileId);
  for (const key of progKeys) await tx.objectStore('programs').delete(key);

  const sessKeys = await tx.objectStore('workoutSessions').index('by-profile').getAllKeys(targetProfileId);
  for (const key of sessKeys) await tx.objectStore('workoutSessions').delete(key);

  const noteKeys = await tx.objectStore('machineNotes').index('by-profile').getAllKeys(targetProfileId);
  for (const key of noteKeys) await tx.objectStore('machineNotes').delete(key);

  const badgeKeys = await tx.objectStore('achievements').index('by-profile').getAllKeys(targetProfileId);
  for (const key of badgeKeys) await tx.objectStore('achievements').delete(key);

  await tx.objectStore('profiles').put(remapped.profile);
  for (const p of remapped.programs) await tx.objectStore('programs').put(p);
  for (const s of remapped.sessions) await tx.objectStore('workoutSessions').put(s);
  for (const n of remapped.machineNotes) await tx.objectStore('machineNotes').put(n);
  for (const a of remapped.achievements) await tx.objectStore('achievements').put(a);
  await tx.objectStore('meta').put({ key: ACTIVE_PROFILE_META_KEY, value: targetProfileId });
  await tx.done;

  const active =
    remapped.programs.find((p) => p.id === remapped.profile.activeProgramId) ??
    remapped.programs.find((p) => p.status === 'active') ??
    remapped.programs[0] ??
    null;

  return { profile: remapped.profile, program: active };
}

export async function applyProgramUpdate(
  profileId: string,
  incoming: ProgramUpdate,
  nowIso = new Date().toISOString()
): Promise<{
  newProgram: TrainingProgram;
  archivedCount: number;
  updatedProfile: UserProfile;
}> {
  const newProgramId = makeProgramId();
  const newProgram = TrainingProgramSchema.parse({
    id: newProgramId,
    profileId,
    title: incoming.title,
    monthNumber: incoming.monthNumber,
    phase: incoming.phase,
    weeksPlanned: incoming.weeksPlanned,
    ...(incoming.deloadWeek !== undefined ? { deloadWeek: incoming.deloadWeek } : {}),
    source: 'ai_import',
    status: 'active',
    createdAt: nowIso,
    days: incoming.days,
  });

  const db = await getDB();
  const tx = db.transaction(['programs', 'profiles'], 'readwrite');
  const existingPrograms = await tx.objectStore('programs').index('by-profile').getAll(profileId);
  let archivedCount = 0;

  for (const prog of existingPrograms) {
    if (prog.status === 'active') {
      await tx.objectStore('programs').put({ ...prog, status: 'archived' });
      archivedCount += 1;
    }
  }

  await tx.objectStore('programs').put(newProgram);

  const currentProfile = await tx.objectStore('profiles').get(profileId);
  if (!currentProfile) {
    throw new Error('Профиль не найден');
  }

  const updatedProfile = UserProfileSchema.parse({
    ...currentProfile,
    activeProgramId: newProgramId,
    rotationIndex: 0,
  });
  await tx.objectStore('profiles').put(updatedProfile);
  await tx.done;

  return { newProgram, archivedCount, updatedProfile };
}
