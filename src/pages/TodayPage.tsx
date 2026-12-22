import { useState } from 'react';
import { getExerciseById } from '../data/catalog';
import {
  detectSoftReturn,
  isPlannedDeloadWeek,
  shouldSuggestReactiveDeload,
} from '../engine/readiness';
import type { TrainingProgram, UserProfile, WorkoutSession } from '../storage/schemas';
import { getMetaFlag, setMetaFlag } from '../storage/workouts';

interface TodayPageProps {
  profile: UserProfile;
  program: TrainingProgram;
  completedSessions: WorkoutSession[];
  draftSession: WorkoutSession | null;
  onStartDay: (dayKey: 'A' | 'B' | 'C', acceptReactiveDeload?: boolean) => void;
  onResumeDraft: () => void;
  onDiscardDraft: () => void;
  onOpenExercise: (exerciseId: string) => void;
}

const IOS_BANNER_KEY = 'pt_hide_ios_banner';

function isIosSafariNotStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as { standalone?: boolean }).standalone === true;
  return isIos && !standalone;
}

export function TodayPage({
  profile,
  program,
  completedSessions,
  draftSession,
  onStartDay,
  onResumeDraft,
  onDiscardDraft,
  onOpenExercise,
}: TodayPageProps) {
  const defaultDay = program.days[profile.rotationIndex % program.days.length] ?? program.days[0];
  const [selectedKey, setSelectedKey] = useState<'A' | 'B' | 'C'>(defaultDay.key);
  const [hideIosHint, setHideIosHint] = useState(() => getMetaFlag(IOS_BANNER_KEY));

  const selectedDay = program.days.find((d) => d.key === selectedKey) ?? defaultDay;
  const nowIso = new Date().toISOString();
  const softReturn = detectSoftReturn(completedSessions, nowIso);
  const completedInProgram = completedSessions.filter((s) => s.programId === program.id).length;
  const plannedDeload = isPlannedDeloadWeek(program, completedInProgram, profile.frequencyPerWeek);
  const reactiveDeload = !plannedDeload && !softReturn.active && shouldSuggestReactiveDeload(completedSessions, nowIso);
  const showIosHint = isIosSafariNotStandalone() && !hideIosHint;

  return (
    <>
      {showIosHint && (
        <section className="card" style={{ borderColor: 'var(--sky)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span className="pill pill--sky">Совет для iPhone</span>
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                setMetaFlag(IOS_BANNER_KEY);
                setHideIosHint(true);
              }}
            >
              Скрыть
            </button>
          </div>
          <p className="card-text">
            Нажмите «Поделиться» → <strong>«На экран „Домой“»</strong>. Так приложение откроется на весь экран,
            а данные тренировок будут защищены от автоочистки Safari.
          </p>
        </section>
      )}

      {draftSession && (
        <section className="card card--accent">
          <span className="pill pill--gold">Незавершённая тренировка</span>
          <h2 className="card-title">{draftSession.dayTitle}</h2>
          <p className="card-text">
            Все отмеченные подходы сохранились автоматически — можно спокойно продолжить.
          </p>
          <div className="action-row">
            <button type="button" className="btn-secondary" onClick={onDiscardDraft}>
              Сбросить
            </button>
            <button type="button" className="btn-primary" onClick={onResumeDraft}>
              Продолжить
            </button>
          </div>
        </section>
      )}

      {softReturn.active && (
        <section className="card" style={{ borderColor: 'var(--success)' }}>
          <span className="pill pill--success">Мягкий возврат</span>
          <p className="card-text" style={{ color: 'var(--ink)' }}>{softReturn.messageRu}</p>
        </section>
      )}

      {plannedDeload && !softReturn.active && (
        <section className="card" style={{ borderColor: 'var(--sky)' }}>
          <span className="pill pill--sky">Разгрузочная неделя (делоад)</span>
          <p className="card-text" style={{ color: 'var(--ink)' }}>
            На этой неделе меньше подходов и спокойный темп — суставы и мышцы восстановятся, чтобы дальше идти легче.
          </p>
        </section>
      )}

      {reactiveDeload && (
        <section className="card" style={{ borderColor: 'var(--gold)' }}>
          <span className="pill pill--gold">Пора немного выдохнуть</span>
          <p className="card-text">
            В последние 2 недели часто было тяжело и чувствовалась усталость. Можно провести эту тренировку в лёгком разгрузочном режиме.
          </p>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => onStartDay(selectedDay.key, true)}
          >
            Начать в разгрузочном режиме
          </button>
        </section>
      )}

      <section className="card card--accent">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span className="pill pill--gold">{program.title}</span>
          <span className="card-text" style={{ fontSize: 13 }}>
            Всего: {completedSessions.length}
          </span>
        </div>

        <h2 className="card-title">{selectedDay.title}</h2>
        <p className="card-text">
          Разминка ({selectedDay.warmupIds.length}) · Силовая ({selectedDay.exercises.length}) · Кардио ({selectedDay.cardio.minutes} мин) · Заминка ({selectedDay.cooldownIds.length})
        </p>

        <div className="segmented" role="group" aria-label="Выбор дня ротации">
          {program.days.map((day) => (
            <button
              key={day.key}
              type="button"
              className="segmented-btn"
              aria-pressed={day.key === selectedDay.key}
              onClick={() => setSelectedKey(day.key)}
            >
              День {day.key}{day.key === defaultDay.key ? ' •' : ''}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="btn-primary"
          onClick={() => onStartDay(selectedDay.key)}
        >
          Начать тренировку
        </button>
      </section>

      <section className="card">
        <span className="card-label">План силовой части (нажмите, чтобы посмотреть технику)</span>
        <div className="preview-list">
          {selectedDay.exercises.map((pe, idx) => {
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
                    {pe.targetSets} подх. × {pe.repRange[0]}–{pe.repRange[1]} повт.
                  </small>
                </div>
                <span className="preview-arrow">›</span>
              </button>
            );
          })}
        </div>
      </section>
    </>
  );
}
