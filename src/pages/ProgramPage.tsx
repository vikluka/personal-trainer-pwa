import { useState } from 'react';
import { getExerciseById, TEMPLATES_CATALOG } from '../data/catalog';
import { isPlannedDeloadWeek } from '../engine/readiness';
import type { TrainingProgram, UserProfile, WorkoutSession } from '../storage/schemas';

interface ProgramPageProps {
  profile: UserProfile;
  program: TrainingProgram;
  completedSessions: WorkoutSession[];
  onOpenExercise: (exerciseId: string) => void;
}

export function ProgramPage({
  profile,
  program,
  completedSessions,
  onOpenExercise,
}: ProgramPageProps) {
  const [openDayKey, setOpenDayKey] = useState<'A' | 'B' | 'C'>('A');
  const completedInProgram = completedSessions.filter((s) => s.programId === program.id).length;
  const totalPlannedWorkouts = program.weeksPlanned * profile.frequencyPerWeek;
  const pct = Math.min(100, Math.round((completedInProgram / Math.max(1, totalPlannedWorkouts)) * 100));
  const currentWeek = Math.min(
    program.weeksPlanned,
    Math.floor(completedInProgram / profile.frequencyPerWeek) + 1
  );
  const inDeload = isPlannedDeloadWeek(program, completedInProgram, profile.frequencyPerWeek);

  return (
    <>
      <section className="card card--accent">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span className="pill pill--gold">Месяц {program.monthNumber} · Неделя {currentWeek} из {program.weeksPlanned}</span>
          {inDeload && <span className="pill pill--sky">Делоад</span>}
        </div>
        <h2 className="card-title">{program.title}</h2>
        <div className="progress-bar" aria-hidden="true">
          <div className="progress-bar-fill" style={{ width: `${pct}%` }} />
        </div>
        <p className="card-text">
          Выполнено {completedInProgram} из ~{totalPlannedWorkouts} тренировок блока.
          Разгрузочная неделя: {program.deloadWeek ? `неделя ${program.deloadWeek}` : 'по самочувствию'}.
        </p>
      </section>

      <section className="card">
        <span className="card-label">Ротация А → Б → В (без привязки к дням недели)</span>
        <div className="segmented">
          {program.days.map((d) => (
            <button
              key={d.key}
              type="button"
              className="segmented-btn"
              aria-pressed={openDayKey === d.key}
              onClick={() => setOpenDayKey(d.key)}
            >
              День {d.key}
            </button>
          ))}
        </div>

        {program.days
          .filter((d) => d.key === openDayKey)
          .map((day) => (
            <div key={day.key} className="preview-list" style={{ marginTop: 8 }}>
              <strong style={{ fontSize: 17 }}>{day.title}</strong>
              {day.exercises.map((pe, idx) => {
                const ex = getExerciseById(pe.exerciseId);
                return (
                  <button
                    key={`${pe.exerciseId}-${idx}`}
                    type="button"
                    className="preview-row"
                    onClick={() => ex && onOpenExercise(ex.id)}
                  >
                    <span className="preview-num">{idx + 1}</span>
                    <div style={{ flex: 1, textAlign: 'left' }}>
                      <strong>{ex?.nameRu ?? pe.exerciseId}</strong>
                      <small>
                        {pe.targetSets} × {pe.repRange[0]}–{pe.repRange[1]} · {pe.restHint}
                      </small>
                    </div>
                    <span className="preview-arrow">›</span>
                  </button>
                );
              })}
              <div className="card-text" style={{ fontSize: 14, paddingTop: 4 }}>
                Кардио в конце: <strong>{day.cardio.minutes} мин</strong> ({getExerciseById(day.cardio.machineId)?.nameRu ?? day.cardio.machineId})
              </div>
            </div>
          ))}
      </section>

      <section className="card">
        <span className="card-label">Маршрут на 6 месяцев</span>
        <div className="roadmap-list">
          {TEMPLATES_CATALOG.roadmap6Months.map((item) => {
            const isCurrent = item.month === program.monthNumber;
            const isDone = item.month < program.monthNumber;
            return (
              <div
                key={item.month}
                className={`roadmap-item ${isCurrent ? 'roadmap-item--current' : ''}`}
              >
                <div className="roadmap-top">
                  <strong>
                    Месяц {item.month}: {item.titleRu}
                  </strong>
                  {isCurrent && <span className="pill pill--gold">Сейчас</span>}
                  {isDone && <span className="pill pill--success">Пройден</span>}
                </div>
                <p className="card-text" style={{ fontSize: 14 }}>{item.goalRu}</p>
                <small style={{ color: 'var(--ink-muted)', fontSize: 12 }}>
                  {item.setsHintRu} · {item.repsHintRu}
                </small>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
