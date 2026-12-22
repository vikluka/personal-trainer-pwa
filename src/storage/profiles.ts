import { getDB } from './db';
import { buildStarterProgram } from '../engine/programBuilder';
import {
  TrainingProgramSchema,
  UserProfileSchema,
  type TrainingProgram,
  type UserProfile,
} from './schemas';

const ACTIVE_PROFILE_META_KEY = 'activeProfileId';

export type NewProfileInput = Pick<
  UserProfile,
  'name' | 'sex' | 'age' | 'level' | 'goal' | 'limitations' | 'limitationNote' | 'frequencyPerWeek' | 'sessionMinutes' | 'gymPreset'
> & {
  theme: UserProfile['settings']['theme'];
  showRirRpe: boolean;
};

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function listProfiles(): Promise<UserProfile[]> {
  const db = await getDB();
  const all = await db.getAll('profiles');
  return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function getActiveProfileId(): Promise<string | null> {
  const db = await getDB();
  const entry = await db.get('meta', ACTIVE_PROFILE_META_KEY);
  return typeof entry?.value === 'string' ? entry.value : null;
}

export async function setActiveProfileId(profileId: string): Promise<void> {
  const db = await getDB();
  await db.put('meta', { key: ACTIVE_PROFILE_META_KEY, value: profileId });
}

export async function getActiveProgramForProfile(
  profileId: string
): Promise<TrainingProgram | null> {
  const db = await getDB();
  const programs = await db.getAllFromIndex('programs', 'by-profile', profileId);
  return programs.find((p) => p.status === 'active') ?? programs[0] ?? null;
}

export async function createProfileWithStarterProgram(
  input: NewProfileInput
): Promise<{ profile: UserProfile; program: TrainingProgram }> {
  const nowIso = new Date().toISOString();
  const profileId = makeId('profile');
  const programId = makeId('prog');

  const program = TrainingProgramSchema.parse(
    buildStarterProgram(
      {
        id: profileId,
        level: input.level,
        goal: input.goal,
        limitations: input.limitations.length > 0 ? input.limitations : ['none'],
        frequencyPerWeek: input.frequencyPerWeek,
        sessionMinutes: input.sessionMinutes,
        gymPreset: input.gymPreset,
      },
      programId,
      nowIso
    )
  );

  const profile = UserProfileSchema.parse({
    id: profileId,
    name: input.name.trim(),
    sex: input.sex,
    age: input.age,
    level: input.level,
    goal: input.goal,
    limitations: input.limitations.length > 0 ? input.limitations : ['none'],
    ...(input.limitationNote?.trim() ? { limitationNote: input.limitationNote.trim() } : {}),
    frequencyPerWeek: input.frequencyPerWeek,
    sessionMinutes: input.sessionMinutes,
    gymPreset: input.gymPreset,
    activeProgramId: programId,
    rotationIndex: 0,
    settings: {
      theme: input.theme,
      showRirRpe: input.showRirRpe,
    },
    createdAt: nowIso,
  });

  const db = await getDB();
  const tx = db.transaction(['profiles', 'programs', 'meta'], 'readwrite');
  await tx.objectStore('profiles').put(profile);
  await tx.objectStore('programs').put(program);
  await tx.objectStore('meta').put({ key: ACTIVE_PROFILE_META_KEY, value: profileId });
  await tx.done;

  return { profile, program };
}

export async function updateProfileSettings(
  profileId: string,
  partial: Partial<UserProfile['settings']>
): Promise<UserProfile | null> {
  const db = await getDB();
  const current = await db.get('profiles', profileId);
  if (!current) return null;

  const updated = UserProfileSchema.parse({
    ...current,
    settings: {
      ...current.settings,
      ...partial,
    },
  });
  await db.put('profiles', updated);
  return updated;
}

export async function deleteProfileIsolated(profileId: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(
    ['profiles', 'programs', 'workoutSessions', 'machineNotes', 'achievements', 'meta'],
    'readwrite'
  );

  await tx.objectStore('profiles').delete(profileId);

  const progKeys = await tx.objectStore('programs').index('by-profile').getAllKeys(profileId);
  for (const key of progKeys) await tx.objectStore('programs').delete(key);

  const sessKeys = await tx.objectStore('workoutSessions').index('by-profile').getAllKeys(profileId);
  for (const key of sessKeys) await tx.objectStore('workoutSessions').delete(key);

  const noteKeys = await tx.objectStore('machineNotes').index('by-profile').getAllKeys(profileId);
  for (const key of noteKeys) await tx.objectStore('machineNotes').delete(key);

  const badgeKeys = await tx.objectStore('achievements').index('by-profile').getAllKeys(profileId);
  for (const key of badgeKeys) await tx.objectStore('achievements').delete(key);

  const active = await tx.objectStore('meta').get(ACTIVE_PROFILE_META_KEY);
  if (active?.value === profileId) {
    const remaining = await tx.objectStore('profiles').getAll();
    const nextId = remaining[0]?.id ?? null;
    if (nextId) {
      await tx.objectStore('meta').put({ key: ACTIVE_PROFILE_META_KEY, value: nextId });
    } else {
      await tx.objectStore('meta').delete(ACTIVE_PROFILE_META_KEY);
    }
  }

  await tx.done;
}
