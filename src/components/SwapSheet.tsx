import { DIFFICULTY_LABELS, EQUIPMENT_LABELS, getSwapCandidates } from '../data/catalog';
import type { ExerciseDefinition } from '../storage/exerciseSchema';
import { ExerciseMedia } from './ExerciseMedia';

interface SwapSheetProps {
  currentExercise: ExerciseDefinition;
  onSwap: (newExerciseId: string, scope: 'today' | 'program') => void;
  onClose: () => void;
}

export function SwapSheet({ currentExercise, onSwap, onClose }: SwapSheetProps) {
  const candidates = getSwapCandidates(currentExercise.id);

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div>
            <span className="pill pill--sky" style={{ marginBottom: 6 }}>Тренажёр занят?</span>
            <h2 className="card-title">Заменить «{currentExercise.nameRu}»</h2>
          </div>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>

        {candidates.length === 0 ? (
          <p className="card-text">Для этого упражнения пока нет равноценных замен.</p>
        ) : (
          <div className="choice-list">
            {candidates.map((cand) => (
              <div key={cand.id} className="swap-card">
                <div className="swap-card-top">
                  <ExerciseMedia exercise={cand} compact />
                  <div style={{ flex: 1 }}>
                    <strong>{cand.nameRu}</strong>
                    <div className="card-text" style={{ fontSize: 13 }}>
                      {DIFFICULTY_LABELS[cand.difficulty]} · {EQUIPMENT_LABELS[cand.equipment]}
                    </div>
                  </div>
                </div>
                <div className="action-row">
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ minHeight: 44, fontSize: 14 }}
                    onClick={() => onSwap(cand.id, 'today')}
                  >
                    Только сегодня
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ minHeight: 44, fontSize: 14 }}
                    onClick={() => onSwap(cand.id, 'program')}
                  >
                    В план
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
