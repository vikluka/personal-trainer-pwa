import { getDB } from './db';
import {
  MachineNoteSchema,
  TrainingProgramSchema,
  UserProfileSchema,
  WorkoutSessionSchema,
  type MachineNote,
  type TrainingProgram,
  type UserProfile,
  type WorkoutSession,
} from './schemas';

export async function getSessionsForProfile(profileId: string): Promise<WorkoutSession[]> {
  const db = await getDB();
  const all = await db.getAllFromIndex('workoutSessions', 'by-profile', profileId);
  return all.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export async function getCompletedSessions(profileId: string): Promise<WorkoutSession[]> {
  const all = await getSessionsForProfile(profileId);
  return all.filter((s) => s.status === 'completed');
}

export async function getInProgressSession(profileId: string): Promise<WorkoutSession | null> {
  const all = await getSessionsForProfile(profileId);
  return all.find((s) => s.status === 'in_progress') ?? null;
}

export async function saveSessionDraft(session: WorkoutSession): Promise<void> {
  const validated = WorkoutSessionSchema.parse(session);
  const db = await getDB();
  await db.put('workoutSessions', validated);
}

export async function deleteSessionDraft(sessionId: string): Promise<void> {
  const db = await getDB();
  await db.delete('workoutSessions', sessionId);
}

export async function completeSessionAndAdvance(
  session: WorkoutSession,
  profileId: string,
  daysCount: number
): Promise<{ session: WorkoutSession; profile: UserProfile }> {
  const validatedSession = WorkoutSessionSchema.parse({
    ...session,
    status: 'completed',
  });

  const db = await getDB();
  const tx = db.transaction(['workoutSessions', 'profiles'], 'readwrite');
  await tx.objectStore('workoutSessions').put(validatedSession);

  const currentProfile = await tx.objectStore('profiles').get(profileId);
  if (!currentProfile) {
    throw new Error('Профиль не найден');
  }

  const nextRotation = daysCount > 0 ? (currentProfile.rotationIndex + 1) % daysCount : 0;
  const updatedProfile = UserProfileSchema.parse({
    ...currentProfile,
    rotationIndex: nextRotation,
  });
  await tx.objectStore('profiles').put(updatedProfile);
  await tx.done;

  return { session: validatedSession, profile: updatedProfile };
}

export async function getMachineNotesForProfile(
  profileId: string
): Promise<Record<string, MachineNote>> {
  const db = await getDB();
  const rows = await db.getAllFromIndex('machineNotes', 'by-profile', profileId);
  const map: Record<string, MachineNote> = {};
  for (const r of rows) {
    map[r.exerciseId] = r;
  }
  return map;
}

export async function saveMachineNote(
  profileId: string,
  exerciseId: string,
  note: string,
  weightStepKg?: number
): Promise<MachineNote> {
  const entry = MachineNoteSchema.parse({
    profileId,
    exerciseId,
    note: note.trim(),
    ...(weightStepKg && weightStepKg > 0 ? { weightStepKg } : {}),
    updatedAt: new Date().toISOString(),
  });
  const db = await getDB();
  await db.put('machineNotes', entry);
  return entry;
}

export async function replaceExerciseInProgramDay(
  programId: string,
  dayKey: 'A' | 'B' | 'C',
  oldExerciseId: string,
  newExerciseId: string
): Promise<TrainingProgram> {
  const db = await getDB();
  const current = await db.get('programs', programId);
  if (!current) {
    throw new Error('Программа не найдена');
  }

  const updated = TrainingProgramSchema.parse({
    ...current,
    days: current.days.map((day) =>
      day.key !== dayKey
        ? day
        : {
            ...day,
            exercises: day.exercises.map((ex) =>
              ex.exerciseId === oldExerciseId ? { ...ex, exerciseId: newExerciseId } : ex
            ),
          }
    ),
  });

  await db.put('programs', updated);
  return updated;
}

export function getMetaFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

export function setMetaFlag(key: string): void {
  try {
    localStorage.setItem(key, '1');
  } catch {
    // ignore
  }
}
