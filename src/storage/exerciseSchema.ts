import { z } from 'zod';

export const ExerciseCategorySchema = z.enum([
  'warmup',
  'strength',
  'core',
  'cardio',
  'cooldown',
]);

export const ExerciseDifficultySchema = z.enum(['easy', 'medium', 'hard']);

export const MovementPatternSchema = z.enum([
  'squat',
  'hinge',
  'push_h',
  'push_v',
  'pull_h',
  'pull_v',
  'lunge',
  'core',
  'isolation',
  'mobility',
  'cardio',
  'stretch',
]);

export const EquipmentSchema = z.enum([
  'technogym_machine',
  'cable',
  'leverage',
  'dumbbell',
  'barbell',
  'bodyweight',
  'bench',
  'cardio_machine',
]);

export const ContraindicationSchema = z.enum(['knees', 'back', 'shoulders', 'neck']);

export const ExerciseDefinitionSchema = z.object({
  id: z.string().min(1),
  nameRu: z.string().min(1),
  category: ExerciseCategorySchema,
  difficulty: ExerciseDifficultySchema,
  movementPattern: MovementPatternSchema,
  equipment: EquipmentSchema,
  primaryMuscles: z.array(z.string().min(1)).min(1),
  secondaryMuscles: z.array(z.string().min(1)),
  contraindications: z.array(ContraindicationSchema),
  swapGroupId: z.string().min(1),
  defaultStepKg: z.number().min(0).max(20),
  media: z.object({
    start: z.string().min(1),
    end: z.string().min(1).optional(),
    source: z.enum(['repdb', 'custom_svg']),
  }),
  stepsRu: z.array(z.string().min(1)).min(2).max(6),
  breathingRu: z.string().min(1),
  mistakesRu: z.array(z.string().min(1)).min(1).max(4),
  restHintRu: z.string().min(1),
});

export const ExerciseCatalogSchema = z.object({
  version: z.literal(1),
  attribution: z.string().min(1),
  exercises: z.array(ExerciseDefinitionSchema).min(1),
});

export const PhaseRoadmapItemSchema = z.object({
  month: z.number().int().min(1).max(6),
  phase: z.enum(['adaptation', 'base', 'consolidation', 'progression']),
  titleRu: z.string().min(1),
  goalRu: z.string().min(1),
  setsHintRu: z.string().min(1),
  repsHintRu: z.string().min(1),
  deloadHintRu: z.string().min(1),
});

export const TemplatesCatalogSchema = z.object({
  version: z.literal(1),
  roadmap6Months: z.array(PhaseRoadmapItemSchema).length(6),
  levelDefaults: z.object({
    zero: z.object({ labelRu: z.string(), repRange: z.tuple([z.number(), z.number()]), setsMain: z.number(), deloadWeek: z.number() }),
    beginner: z.object({ labelRu: z.string(), repRange: z.tuple([z.number(), z.number()]), setsMain: z.number(), deloadWeek: z.number() }),
    intermediate: z.object({ labelRu: z.string(), repRange: z.tuple([z.number(), z.number()]), setsMain: z.number(), deloadWeek: z.number() }),
  }),
});

export type ExerciseDefinition = z.infer<typeof ExerciseDefinitionSchema>;
export type ExerciseCatalog = z.infer<typeof ExerciseCatalogSchema>;
export type TemplatesCatalog = z.infer<typeof TemplatesCatalogSchema>;
