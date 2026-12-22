import { useState } from 'react';
import {
  CATEGORY_LABELS,
  DIFFICULTY_LABELS,
  EQUIPMENT_LABELS,
  getSwapCandidates,
} from '../data/catalog';
import { parseDecimalInput } from '../engine/numberParser';
import type { ExerciseDefinition } from '../storage/exerciseSchema';
import type { MachineNote } from '../storage/schemas';
import { ExerciseMedia } from './ExerciseMedia';

interface ExerciseDetailSheetProps {
  exercise: ExerciseDefinition;
  machineNote?: MachineNote;
  onSaveNote: (exerciseId: string, note: string, weightStepKg?: number) => Promise<void>;
  onSelectExercise?: (exerciseId: string) => void;
  onClose: () => void;
}

export function ExerciseDetailSheet({
  exercise,
  machineNote,
  onSaveNote,
  onSelectExercise,
  onClose,
}: ExerciseDetailSheetProps) {
  const [noteText, setNoteText] = useState(machineNote?.note ?? '');
  const [stepRaw, setStepRaw] = useState(
    machineNote?.weightStepKg ? String(machineNote.weightStepKg).replace('.', ',') : ''
  );
  const [savedToast, setSavedToast] = useState(false);

  const swaps = getSwapCandidates(exercise.id);

  const handleSave = async () => {
    let stepVal: number | undefined;
    if (stepRaw.trim()) {
      const parsed = parseDecimalInput(stepRaw, { min: 0.5, max: 50, allowZero: false });
      if (parsed.ok) stepVal = parsed.value;
    }
    await onSaveNote(exercise.id, noteText, stepVal);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
              <span className="pill pill--gold">{DIFFICULTY_LABELS[exercise.difficulty]}</span>
              <span className="pill">{CATEGORY_LABELS[exercise.category]}</span>
            </div>
            <h2 className="card-title">{exercise.nameRu}</h2>
          </div>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>

        <ExerciseMedia exercise={exercise} />

        <div className="detail-meta">
          <div><strong>Оборудование:</strong> {EQUIPMENT_LABELS[exercise.equipment]}</div>
          <div><strong>Работают:</strong> {exercise.primaryMuscles.join(', ')}</div>
          {exercise.secondaryMuscles.length > 0 && (
            <div><strong>Помогают:</strong> {exercise.secondaryMuscles.join(', ')}</div>
          )}
          <div><strong>Отдых:</strong> {exercise.restHintRu}</div>
        </div>

        <div className="detail-block">
          <h3>Техника выполнения</h3>
          <ol className="detail-ol">
            {exercise.stepsRu.map((st, idx) => (
              <li key={idx}>{st}</li>
            ))}
          </ol>
        </div>

        <div className="detail-callout">
          <strong>Дыхание:</strong> {exercise.breathingRu}
        </div>

        <div className="detail-block">
          <h3>Частые ошибки</h3>
          <ul className="hint-list">
            {exercise.mistakesRu.map((m, idx) => (
              <li key={idx}>{m}</li>
            ))}
          </ul>
        </div>

        <div className="detail-block">
          <h3>Заметка к тренажёру</h3>
          <input
            className="input"
            type="text"
            placeholder="Например, сиденье 4, упор груди 2"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
          />
          {exercise.defaultStepKg > 0 && (
            <label className="field" style={{ marginTop: 8 }}>
              <span className="field-label">
                Шаг плиток / гантелей, кг (по умолчанию {exercise.defaultStepKg})
              </span>
              <input
                className="input"
                type="text"
                inputMode="decimal"
                placeholder={String(exercise.defaultStepKg).replace('.', ',')}
                value={stepRaw}
                onChange={(e) => setStepRaw(e.target.value)}
              />
            </label>
          )}
          <button type="button" className="btn-secondary" style={{ marginTop: 8 }} onClick={handleSave}>
            {savedToast ? 'Сохранено ✓' : 'Сохранить заметку'}
          </button>
        </div>

        {swaps.length > 0 && onSelectExercise && (
          <div className="detail-block">
            <h3>Похожие замены</h3>
            <div className="choice-list">
              {swaps.slice(0, 4).map((sw) => (
                <button
                  key={sw.id}
                  type="button"
                  className="choice-card"
                  onClick={() => onSelectExercise(sw.id)}
                >
                  <strong>{sw.nameRu}</strong>
                  <span>{DIFFICULTY_LABELS[sw.difficulty]} · {EQUIPMENT_LABELS[sw.equipment]}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
