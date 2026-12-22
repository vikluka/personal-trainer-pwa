import { useMemo, useState } from 'react';
import {
  CATEGORY_LABELS,
  DIFFICULTY_LABELS,
  EQUIPMENT_LABELS,
  EXERCISE_CATALOG,
} from '../data/catalog';
import type { ExerciseDefinition } from '../storage/exerciseSchema';
import { ExerciseMedia } from '../components/ExerciseMedia';

interface LibraryPageProps {
  onOpenExercise: (exerciseId: string) => void;
}

const CAT_FILTERS: Array<{ value: 'all' | ExerciseDefinition['category']; label: string }> = [
  { value: 'all', label: 'Все' },
  { value: 'warmup', label: 'Разминка' },
  { value: 'strength', label: 'Силовые' },
  { value: 'core', label: 'Кор' },
  { value: 'cardio', label: 'Кардио' },
  { value: 'cooldown', label: 'Заминка' },
];

const DIFF_FILTERS: Array<{ value: 'all' | ExerciseDefinition['difficulty']; label: string }> = [
  { value: 'all', label: 'Любой уровень' },
  { value: 'easy', label: 'Лёгкий' },
  { value: 'medium', label: 'Средний' },
  { value: 'hard', label: 'Тяжёлый' },
];

export function LibraryPage({ onOpenExercise }: LibraryPageProps) {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<'all' | ExerciseDefinition['category']>('all');
  const [diff, setDiff] = useState<'all' | ExerciseDefinition['difficulty']>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EXERCISE_CATALOG.exercises.filter((ex) => {
      if (cat !== 'all' && ex.category !== cat) return false;
      if (diff !== 'all' && ex.difficulty !== diff) return false;
      if (!q) return true;
      const hay = [
        ex.nameRu,
        ...ex.primaryMuscles,
        ...ex.secondaryMuscles,
        EQUIPMENT_LABELS[ex.equipment],
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [query, cat, diff]);

  return (
    <>
      <section className="card">
        <input
          className="input"
          type="search"
          placeholder="Поиск: жим, спина, ягодицы, эллипс..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="chip-scroll">
          {CAT_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              className="chip"
              aria-pressed={cat === f.value}
              onClick={() => setCat(f.value)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="chip-scroll">
          {DIFF_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              className="chip"
              aria-pressed={diff === f.value}
              onClick={() => setDiff(f.value)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <p className="card-text" style={{ fontSize: 13 }}>
          Найдено: <strong>{filtered.length}</strong> из {EXERCISE_CATALOG.exercises.length}
        </p>
      </section>

      <div className="lib-list">
        {filtered.map((ex) => (
          <button
            key={ex.id}
            type="button"
            className="lib-card"
            onClick={() => onOpenExercise(ex.id)}
          >
            <ExerciseMedia exercise={ex} compact />
            <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
              <strong className="lib-title">{ex.nameRu}</strong>
              <div className="lib-meta">
                {DIFFICULTY_LABELS[ex.difficulty]} · {CATEGORY_LABELS[ex.category]}
              </div>
              <div className="lib-muscles">{ex.primaryMuscles.join(', ')}</div>
            </div>
            <span className="preview-arrow">›</span>
          </button>
        ))}
      </div>
    </>
  );
}
