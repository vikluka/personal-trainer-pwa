import { getExerciseMediaUrl } from '../data/catalog';
import type { ExerciseDefinition } from '../storage/exerciseSchema';

interface ExerciseMediaProps {
  exercise: ExerciseDefinition;
  compact?: boolean;
}

/**
 * Показывает плоские офлайн-иллюстрации «Старт / Финиш» (или одиночный кадр).
 */
export function ExerciseMedia({ exercise, compact = false }: ExerciseMediaProps) {
  const startUrl = getExerciseMediaUrl(exercise.media.start);
  const endUrl = exercise.media.end ? getExerciseMediaUrl(exercise.media.end) : null;

  if (compact) {
    return (
      <div className="media-thumb">
        <img src={startUrl} alt={exercise.nameRu} loading="lazy" />
      </div>
    );
  }

  if (!endUrl) {
    return (
      <div className="media-single">
        <img src={startUrl} alt={exercise.nameRu} />
      </div>
    );
  }

  return (
    <div className="media-pair">
      <figure className="media-frame">
        <img src={startUrl} alt={`${exercise.nameRu} — старт`} />
        <figcaption>Старт</figcaption>
      </figure>
      <figure className="media-frame">
        <img src={endUrl} alt={`${exercise.nameRu} — финиш`} />
        <figcaption>Финиш</figcaption>
      </figure>
    </div>
  );
}
