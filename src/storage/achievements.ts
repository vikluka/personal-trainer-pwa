import { getDB } from './db';
import { evaluateEarnedBadges } from '../data/achievements';
import { AchievementSchema, type Achievement, type WorkoutSession } from './schemas';

export async function getAchievementsForProfile(profileId: string): Promise<Achievement[]> {
  const db = await getDB();
  return db.getAllFromIndex('achievements', 'by-profile', profileId);
}

/**
 * Пересчитывает и сохраняет только НОВЫЕ значки профиля (старые не удаляются никогда).
 * Возвращает список только что открытых значков.
 */
export async function syncAchievementsForProfile(
  profileId: string,
  completedSessions: WorkoutSession[]
): Promise<{ all: Achievement[]; newlyUnlocked: Achievement[] }> {
  const db = await getDB();
  const existing = await db.getAllFromIndex('achievements', 'by-profile', profileId);
  const existingIds = new Set(existing.map((a) => a.badgeId));

  const candidates = evaluateEarnedBadges(completedSessions);
  const newlyUnlocked: Achievement[] = [];

  if (candidates.some((c) => !existingIds.has(c.badgeId))) {
    const tx = db.transaction('achievements', 'readwrite');
    for (const c of candidates) {
      if (existingIds.has(c.badgeId)) continue;
      const entry = AchievementSchema.parse({
        profileId,
        badgeId: c.badgeId,
        unlockedAt: c.unlockedAt,
        workoutId: c.workoutId,
        description: c.description,
      });
      await tx.store.put(entry);
      newlyUnlocked.push(entry);
    }
    await tx.done;
  }

  return {
    all: [...existing, ...newlyUnlocked],
    newlyUnlocked,
  };
}
