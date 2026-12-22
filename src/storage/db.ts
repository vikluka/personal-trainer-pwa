import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  Achievement,
  MachineNote,
  MetaEntry,
  TrainingProgram,
  UserProfile,
  WorkoutSession,
} from './schemas';

export const DB_NAME = 'personal_trainer_db';
export const DB_VERSION = 1;

export interface PersonalTrainerDB extends DBSchema {
  profiles: {
    key: string;
    value: UserProfile;
  };
  programs: {
    key: string;
    value: TrainingProgram;
    indexes: {
      'by-profile': string;
    };
  };
  workoutSessions: {
    key: string;
    value: WorkoutSession;
    indexes: {
      'by-profile': string;
      'by-startedAt': string;
    };
  };
  machineNotes: {
    key: [string, string];
    value: MachineNote;
    indexes: {
      'by-profile': string;
    };
  };
  achievements: {
    key: [string, string];
    value: Achievement;
    indexes: {
      'by-profile': string;
    };
  };
  meta: {
    key: string;
    value: MetaEntry;
  };
}

let dbPromise: Promise<IDBPDatabase<PersonalTrainerDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<PersonalTrainerDB>> {
  if (!dbPromise) {
    dbPromise = openDB<PersonalTrainerDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('profiles')) {
          db.createObjectStore('profiles', { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains('programs')) {
          const programs = db.createObjectStore('programs', { keyPath: 'id' });
          programs.createIndex('by-profile', 'profileId');
        }

        if (!db.objectStoreNames.contains('workoutSessions')) {
          const sessions = db.createObjectStore('workoutSessions', { keyPath: 'id' });
          sessions.createIndex('by-profile', 'profileId');
          sessions.createIndex('by-startedAt', 'startedAt');
        }

        if (!db.objectStoreNames.contains('machineNotes')) {
          const notes = db.createObjectStore('machineNotes', {
            keyPath: ['profileId', 'exerciseId'],
          });
          notes.createIndex('by-profile', 'profileId');
        }

        if (!db.objectStoreNames.contains('achievements')) {
          const badges = db.createObjectStore('achievements', {
            keyPath: ['profileId', 'badgeId'],
          });
          badges.createIndex('by-profile', 'profileId');
        }

        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export interface StorageHealthStatus {
  dbReady: boolean;
  dbName: string;
  dbVersion: number;
  storeNames: string[];
  persisted: boolean | null;
  error?: string;
}

export async function requestPersistentStorage(): Promise<boolean | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return null;
  }
  try {
    const already = await navigator.storage.persisted();
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}

export async function inspectStorageHealth(): Promise<StorageHealthStatus> {
  try {
    const db = await getDB();
    const persisted = await requestPersistentStorage();
    return {
      dbReady: true,
      dbName: DB_NAME,
      dbVersion: db.version,
      storeNames: Array.from(db.objectStoreNames),
      persisted,
    };
  } catch (err) {
    return {
      dbReady: false,
      dbName: DB_NAME,
      dbVersion: DB_VERSION,
      storeNames: [],
      persisted: null,
      error: err instanceof Error ? err.message : 'Ошибка доступа к IndexedDB',
    };
  }
}
