import { z } from 'zod';

export const ThemeModeSchema = z.enum(['dark', 'light', 'system']);

export const LimitationSchema = z.enum(['none', 'knees', 'back', 'shoulders', 'neck', 'other']);

export const ProfileSettingsSchema = z.object({
  theme: ThemeModeSchema.default('dark'),
  showRirRpe: z.boolean().default(false),
  lastBackupAt: z.string().datetime().optional(),
});

export const UserProfileSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(60),
  sex: z.enum(['female', 'male']),
  age: z.number().int().min(14).max(100),
  level: z.enum(['zero', 'beginner', 'intermediate']),
  goal: z.enum(['weight_loss_habit', 'tone_endurance', 'strength', 'maintenance']),
  limitations: z.array(LimitationSchema),
  limitationNote: z.string().max(300).optional(),
  frequencyPerWeek: z.union([z.literal(2), z.literal(3)]),
  sessionMinutes: z.union([z.literal(45), z.literal(60), z.literal(80)]),
  gymPreset: z.enum(['ddx_technogym', 'general_gym', 'dumbbells_only']),
  activeProgramId: z.string().min(1),
  rotationIndex: z.number().int().min(0).max(2),
  settings: ProfileSettingsSchema,
  createdAt: z.string().datetime(),
});

export const ProgramExerciseSchema = z.object({
  exerciseId: z.string().min(1),
  targetSets: z.number().int().min(1).max(10),
  repRange: z.tuple([z.number().int().min(1).max(50), z.number().int().min(1).max(50)]),
  restHint: z.string().min(1).max(120),
  targetRir: z.number().min(0).max(6),
  progressionRule: z.enum(['double_progression', 'hold', 'light_return']),
  notes: z.string().max(300).optional(),
});

export const CardioPrescriptionSchema = z.object({
  machineId: z.enum(['treadmill', 'elliptical', 'bike_upright', 'bike_recumbent', 'stepper', 'rower']),
  minutes: z.number().min(5).max(90),
  speedKmh: z.number().min(0).max(25).optional(),
  inclinePct: z.number().min(0).max(20).optional(),
  level: z.number().int().min(1).max(30).optional(),
  hint: z.string().max(200).optional(),
});

export const ProgramDaySchema = z.object({
  key: z.enum(['A', 'B', 'C']),
  title: z.string().min(1).max(120),
  warmupIds: z.array(z.string().min(1)),
  exercises: z.array(ProgramExerciseSchema).min(1),
  cardio: CardioPrescriptionSchema,
  cooldownIds: z.array(z.string().min(1)),
});

export const TrainingProgramSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  title: z.string().min(1).max(120),
  monthNumber: z.number().int().min(1).max(60),
  phase: z.enum(['adaptation', 'base', 'consolidation', 'progression', 'custom']),
  weeksPlanned: z.number().int().min(1).max(12),
  deloadWeek: z.number().int().min(1).max(12).optional(),
  source: z.enum(['builtin', 'ai_import', 'manual']),
  status: z.enum(['active', 'archived']),
  createdAt: z.string().datetime(),
  days: z.array(ProgramDaySchema).min(1).max(6),
});

export const EmojiRatingSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
]);

export const LoggedSetSchema = z.object({
  weightKg: z.number().min(0).max(500),
  reps: z.number().int().min(0).max(200),
  completed: z.boolean(),
  completedAt: z.string().datetime().optional(),
});

export const LoggedExerciseSchema = z.object({
  exerciseId: z.string().min(1),
  replacedFromId: z.string().min(1).optional(),
  sets: z.array(LoggedSetSchema),
  emojiRating: EmojiRatingSchema.optional(),
  rirEquivalent: z.number().min(0).max(6).optional(),
  rpeEquivalent: z.number().min(1).max(10).optional(),
});

export const LoggedCardioSchema = z.object({
  machineId: z.enum(['treadmill', 'elliptical', 'bike_upright', 'bike_recumbent', 'stepper', 'rower']),
  minutes: z.number().min(0).max(180),
  speedKmh: z.number().min(0).max(30).optional(),
  inclinePct: z.number().min(0).max(25).optional(),
  distanceKm: z.number().min(0).max(100).optional(),
  level: z.number().int().min(1).max(30).optional(),
  emojiRating: EmojiRatingSchema.optional(),
});

export const WorkoutSessionSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  programId: z.string().min(1),
  dayKey: z.enum(['A', 'B', 'C']),
  dayTitle: z.string().min(1),
  status: z.enum(['in_progress', 'completed']),
  sessionMode: z.enum(['normal', 'deload', 'easy_readiness', 'soft_return']),
  readiness: z.enum(['great', 'ok', 'tired']).optional(),
  startedAt: z.string().datetime(),
  finishedAt: z.string().datetime().optional(),
  durationMin: z.number().min(0).max(300).optional(),
  warmupDone: z.boolean(),
  cooldownDone: z.boolean(),
  exercises: z.array(LoggedExerciseSchema),
  cardio: LoggedCardioSchema.optional(),
  highlights: z.array(z.string()).optional(),
});

export const MachineNoteSchema = z.object({
  profileId: z.string().min(1),
  exerciseId: z.string().min(1),
  note: z.string().max(300),
  weightStepKg: z.number().positive().max(50).optional(),
  updatedAt: z.string().datetime(),
});

export const AchievementSchema = z.object({
  profileId: z.string().min(1),
  badgeId: z.string().min(1),
  unlockedAt: z.string().datetime(),
  workoutId: z.string().min(1).optional(),
  description: z.string().max(200),
});

export const MetaEntrySchema = z.object({
  key: z.string().min(1),
  value: z.unknown(),
});

export const FullBackupSchema = z.object({
  schemaVersion: z.literal(1),
  exportType: z.literal('full_backup'),
  exportedAt: z.string().datetime(),
  profile: UserProfileSchema,
  programs: z.array(TrainingProgramSchema),
  sessions: z.array(WorkoutSessionSchema),
  machineNotes: z.array(MachineNoteSchema),
  achievements: z.array(AchievementSchema),
});

export const ProgramUpdateSchema = z.object({
  schemaVersion: z.literal(1),
  exportType: z.literal('program_update'),
  title: z.string().trim().min(1).max(120),
  monthNumber: z.number().int().min(1).max(60),
  phase: z.enum(['adaptation', 'base', 'consolidation', 'progression', 'custom']),
  weeksPlanned: z.number().int().min(1).max(12),
  deloadWeek: z.number().int().min(1).max(12).optional(),
  days: z.array(ProgramDaySchema).min(1).max(6),
});

export type UserProfile = z.infer<typeof UserProfileSchema>;
export type ProgramExercise = z.infer<typeof ProgramExerciseSchema>;
export type ProgramDay = z.infer<typeof ProgramDaySchema>;
export type TrainingProgram = z.infer<typeof TrainingProgramSchema>;
export type WorkoutSession = z.infer<typeof WorkoutSessionSchema>;
export type LoggedExercise = z.infer<typeof LoggedExerciseSchema>;
export type MachineNote = z.infer<typeof MachineNoteSchema>;
export type Achievement = z.infer<typeof AchievementSchema>;
export type MetaEntry = z.infer<typeof MetaEntrySchema>;
export type FullBackup = z.infer<typeof FullBackupSchema>;
export type ProgramUpdate = z.infer<typeof ProgramUpdateSchema>;
