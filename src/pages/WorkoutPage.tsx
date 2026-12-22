import { useEffect, useMemo, useState } from 'react';
import { BADGE_DEFINITIONS } from '../data/achievements';
import { getExerciseById } from '../data/catalog';
import { computeSessionTonnage, computeWorkoutHighlights } from '../engine/analytics';
import { recommendNextCardio } from '../engine/cardio';
import { DIFFICULTY_SCALE, ratingToRirRpe, type EmojiRating } from '../engine/difficulty';
import { formatWeightRu, parseDecimalInput } from '../engine/numberParser';
import { recommendNextLoad } from '../engine/progression';
import {
  adjustSetsForMode,
  resolveSessionMode,
  type ReadinessChoice,
} from '../engine/readiness';
import type {
  Achievement,
  LoggedExercise,
  MachineNote,
  TrainingProgram,
  UserProfile,
  WorkoutSession,
} from '../storage/schemas';
import { getMetaFlag, setMetaFlag } from '../storage/workouts';
import { BadgeIcon } from '../components/BadgeIcon';
import { ExerciseMedia } from '../components/ExerciseMedia';
import { SwapSheet } from '../components/SwapSheet';

type BlockKey = 'readiness' | 'warmup' | 'strength' | 'cardio' | 'cooldown' | 'done';

const EMOJI_HINT_KEY = 'pt_hide_emoji_hint';

const CARDIO_MACHINES: Array<{ id: NonNullable<WorkoutSession['cardio']>['machineId']; label: string }> = [
  { id: 'elliptical', label: 'Эллипс' },
  { id: 'treadmill', label: 'Дорожка' },
  { id: 'bike_upright', label: 'Вело (верт.)' },
  { id: 'bike_recumbent', label: 'Вело (гориз.)' },
  { id: 'stepper', label: 'Степпер' },
  { id: 'rower', label: 'Гребной' },
];

const MODE_LABELS: Record<WorkoutSession['sessionMode'], string> = {
  normal: 'Обычный режим',
  easy_readiness: 'Щадящий режим',
  deload: 'Разгрузочная неделя',
  soft_return: 'Мягкий возврат',
};

interface WorkoutPageProps {
  profile: UserProfile;
  program: TrainingProgram;
  initialSession: WorkoutSession;
  completedSessions: WorkoutSession[];
  machineNotes: Record<string, MachineNote>;
  softReturnActive: boolean;
  softReturnReductionPct: number;
  plannedDeload: boolean;
  acceptReactiveDeload?: boolean;
  onDraftChange: (session: WorkoutSession) => void;
  onFinish: (session: WorkoutSession) => Promise<{ session: WorkoutSession; newlyUnlocked: Achievement[] }>;
  onSwapInProgram: (oldId: string, newId: string) => Promise<void>;
  onOpenExercise: (exerciseId: string) => void;
  onExit: () => void;
}

export function WorkoutPage({
  profile,
  program,
  initialSession,
  completedSessions,
  machineNotes,
  softReturnActive,
  softReturnReductionPct,
  plannedDeload,
  acceptReactiveDeload,
  onDraftChange,
  onFinish,
  onSwapInProgram,
  onOpenExercise,
  onExit,
}: WorkoutPageProps) {
  const day = program.days.find((d) => d.key === initialSession.dayKey) ?? program.days[0];
  const [session, setSession] = useState<WorkoutSession>(initialSession);
  const [block, setBlock] = useState<BlockKey>(
    initialSession.readiness || initialSession.warmupDone ? 'strength' : 'readiness'
  );
  const [activeExIdx, setActiveExIdx] = useState(0);
  const [showEmojiHint, setShowEmojiHint] = useState(() => !getMetaFlag(EMOJI_HINT_KEY));
  const [swapOpen, setSwapOpen] = useState(false);
  const [finishedSession, setFinishedSession] = useState<WorkoutSession | null>(null);
  const [newBadges, setNewBadges] = useState<Achievement[]>([]);
  const [saving, setSaving] = useState(false);
  const [weightInputs, setWeightInputs] = useState<Record<string, string>>({});
  const [repsInputs, setRepsInputs] = useState<Record<string, string>>({});

  // Локальные чекбоксы разминки и заминки
  const [warmChecked, setWarmChecked] = useState<Record<string, boolean>>({});
  const [coolChecked, setCoolChecked] = useState<Record<string, boolean>>({});

  // Автосохранение черновика при любом изменении
  useEffect(() => {
    if (block === 'done') return;
    onDraftChange(session);
  }, [session, block, onDraftChange]);

  const exerciseNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const ex of session.exercises) {
      map[ex.exerciseId] = getExerciseById(ex.exerciseId)?.nameRu ?? ex.exerciseId;
    }
    return map;
  }, [session.exercises]);

  const lastCardio = useMemo(
    () => completedSessions.find((s) => s.cardio && s.cardio.minutes > 0)?.cardio,
    [completedSessions]
  );

  const cardioSuggestion = useMemo(
    () => recommendNextCardio(day.cardio.minutes, lastCardio, session.sessionMode),
    [day.cardio.minutes, lastCardio, session.sessionMode]
  );

  const selectReadiness = (choice?: ReadinessChoice) => {
    const nextMode = resolveSessionMode({
      readiness: choice,
      softReturnActive,
      plannedDeload,
      acceptReactiveDeload,
    });

    const adjustedExercises: LoggedExercise[] = session.exercises.map((ex, i) => {
      const planned = day.exercises[i];
      if (!planned || ex.sets.some((s) => s.completed)) return ex;
      const targetSets = adjustSetsForMode(planned.targetSets, nextMode);
      const sets = Array.from({ length: targetSets }, (_, sIdx) => {
        return ex.sets[sIdx] ?? { weightKg: 0, reps: planned.repRange[0], completed: false };
      });
      return { ...ex, sets };
    });

    setSession((prev) => ({
      ...prev,
      readiness: choice,
      sessionMode: nextMode,
      exercises: adjustedExercises,
    }));
    setBlock('warmup');
  };

  const currentLog = session.exercises[activeExIdx];
  const currentPlanned = day.exercises[activeExIdx];
  const currentExDef = currentLog ? getExerciseById(currentLog.exerciseId) : undefined;
  const currentNote = currentLog ? machineNotes[currentLog.exerciseId] : undefined;

  const progressionRec = useMemo(() => {
    if (!currentLog || !currentExDef) return null;
    const history = completedSessions
      .map((s) => {
        const match = s.exercises.find((e) => e.exerciseId === currentLog.exerciseId);
        if (!match) return null;
        return {
          sessionMode: s.sessionMode,
          sets: match.sets,
          emojiRating: match.emojiRating,
        };
      })
      .filter((h): h is NonNullable<typeof h> => h !== null);

    return recommendNextLoad({
      repRange: currentPlanned?.repRange ?? [12, 15],
      defaultStepKg: currentExDef.defaultStepKg,
      machineWeightStepKg: currentNote?.weightStepKg,
      sessionMode: session.sessionMode,
      softReturnReductionPct,
      history,
    });
  }, [currentLog, currentExDef, currentPlanned, currentNote, completedSessions, session.sessionMode, softReturnReductionPct]);

  const updateSetField = (exIdx: number, setIdx: number, field: 'weight' | 'reps', raw: string) => {
    const key = `${exIdx}-${setIdx}`;
    if (field === 'weight') {
      setWeightInputs((prev) => ({ ...prev, [key]: raw }));
      const parsed = parseDecimalInput(raw, { min: 0, max: 500, allowZero: true });
      if (!parsed.ok) return;
      setSession((prev) => ({
        ...prev,
        exercises: prev.exercises.map((ex, i) =>
          i !== exIdx
            ? ex
            : {
                ...ex,
                sets: ex.sets.map((s, si) => (si !== setIdx ? s : { ...s, weightKg: parsed.value })),
              }
        ),
      }));
    } else {
      const cleaned = raw.replace(/\D/g, '').slice(0, 3);
      setRepsInputs((prev) => ({ ...prev, [key]: cleaned }));
      const reps = cleaned === '' ? 0 : Number.parseInt(cleaned, 10);
      setSession((prev) => ({
        ...prev,
        exercises: prev.exercises.map((ex, i) =>
          i !== exIdx
            ? ex
            : {
                ...ex,
                sets: ex.sets.map((s, si) => (si !== setIdx ? s : { ...s, reps })),
              }
        ),
      }));
    }
  };

  const bumpWeight = (exIdx: number, setIdx: number, delta: number) => {
    const current = session.exercises[exIdx]?.sets[setIdx]?.weightKg ?? 0;
    const next = Math.max(0, Math.round((current + delta) * 100) / 100);
    const key = `${exIdx}-${setIdx}`;
    setWeightInputs((prev) => ({ ...prev, [key]: formatWeightRu(next) }));
    setSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, i) =>
        i !== exIdx
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s, si) => (si !== setIdx ? s : { ...s, weightKg: next })),
            }
      ),
    }));
  };

  const toggleSetDone = (exIdx: number, setIdx: number) => {
    const nowIso = new Date().toISOString();
    setSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, i) =>
        i !== exIdx
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s, si) =>
                si !== setIdx
                  ? s
                  : { ...s, completed: !s.completed, completedAt: !s.completed ? nowIso : undefined }
              ),
            }
      ),
    }));
  };

  const addSet = (exIdx: number) => {
    setSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, i) => {
        if (i !== exIdx) return ex;
        const last = ex.sets[ex.sets.length - 1];
        return {
          ...ex,
          sets: [
            ...ex.sets,
            {
              weightKg: last?.weightKg ?? 0,
              reps: last?.reps ?? currentPlanned?.repRange[0] ?? 12,
              completed: false,
            },
          ],
        };
      }),
    }));
  };

  const removeLastSet = (exIdx: number) => {
    setSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, i) => {
        if (i !== exIdx || ex.sets.length <= 1) return ex;
        return { ...ex, sets: ex.sets.slice(0, -1) };
      }),
    }));
  };

  const setEmojiRating = (exIdx: number, rating: EmojiRating) => {
    const mapped = ratingToRirRpe(rating);
    setSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, i) =>
        i !== exIdx
          ? ex
          : {
              ...ex,
              emojiRating: rating,
              rirEquivalent: mapped.rir,
              rpeEquivalent: mapped.rpe,
            }
      ),
    }));
  };

  const handleSwap = async (newExerciseId: string, scope: 'today' | 'program') => {
    if (!currentLog) return;
    const oldId = currentLog.exerciseId;
    setSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, i) =>
        i !== activeExIdx ? ex : { ...ex, exerciseId: newExerciseId, replacedFromId: oldId }
      ),
    }));
    if (scope === 'program') {
      await onSwapInProgram(oldId, newExerciseId);
    }
    setSwapOpen(false);
  };

  const updateCardio = (patch: Partial<NonNullable<WorkoutSession['cardio']>>) => {
    setSession((prev) => ({
      ...prev,
      cardio: {
        machineId: prev.cardio?.machineId ?? day.cardio.machineId,
        minutes: prev.cardio?.minutes ?? cardioSuggestion.minutes,
        speedKmh: prev.cardio?.speedKmh ?? cardioSuggestion.speedKmh,
        inclinePct: prev.cardio?.inclinePct ?? cardioSuggestion.inclinePct,
        distanceKm: prev.cardio?.distanceKm,
        level: prev.cardio?.level ?? cardioSuggestion.level,
        emojiRating: prev.cardio?.emojiRating,
        ...patch,
      },
    }));
  };

  const handleFinishWorkout = async () => {
    setSaving(true);
    const finishedAt = new Date().toISOString();
    const durationMin = Math.max(
      1,
      Math.round((Date.parse(finishedAt) - Date.parse(session.startedAt)) / 60000)
    );
    const draftCompleted: WorkoutSession = {
      ...session,
      status: 'completed',
      finishedAt,
      durationMin,
      cooldownDone: true,
    };
    const highlights = computeWorkoutHighlights(draftCompleted, completedSessions, exerciseNames);
    const result = await onFinish({ ...draftCompleted, highlights });
    setFinishedSession(result.session);
    setNewBadges(result.newlyUnlocked);
    setSaving(false);
    setBlock('done');
  };

  const cardio = session.cardio ?? {
    machineId: day.cardio.machineId,
    minutes: cardioSuggestion.minutes,
    speedKmh: cardioSuggestion.speedKmh,
    inclinePct: cardioSuggestion.inclinePct,
    level: cardioSuggestion.level,
  };

  // --- ЭКРАН ПОБЕДЫ ---
  if (block === 'done' && finishedSession) {
    const setsDone = finishedSession.exercises.reduce(
      (sum, ex) => sum + ex.sets.filter((s) => s.completed).length,
      0
    );
    const tonnage = computeSessionTonnage(finishedSession);
    return (
      <div className="app-shell">
        <main className="app-main" style={{ paddingBottom: 'calc(var(--safe-bottom) + 32px)' }}>
          <section className="card card--accent" style={{ textAlign: 'center', alignItems: 'center' }}>
            <div style={{ fontSize: 48 }}>🏆</div>
            <span className="pill pill--success">Тренировка завершена</span>
            <h1 className="app-title" style={{ marginTop: 4 }}>Отличная работа!</h1>
            <p className="card-text">{finishedSession.dayTitle}</p>
          </section>

          <div className="kpi-mini-grid">
            <div className="kpi-mini">
              <strong>{finishedSession.durationMin ?? 1} мин</strong>
              <span>Время</span>
            </div>
            <div className="kpi-mini">
              <strong>{setsDone}</strong>
              <span>Подходов</span>
            </div>
            <div className="kpi-mini">
              <strong>{tonnage > 0 ? `${formatWeightRu(tonnage)} кг` : '—'}</strong>
              <span>Общий тоннаж</span>
            </div>
          </div>

          <section className="card">
            <span className="card-label">Победы этой тренировки</span>
            <ul className="win-list">
              {(finishedSession.highlights ?? ['Тренировка в копилке!']).map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </section>

          {newBadges.length > 0 && (
            <section className="card card--accent">
              <span className="card-label">Новые значки</span>
              <div className="new-badges-row">
                {newBadges.map((nb) => {
                  const def = BADGE_DEFINITIONS.find((b) => b.id === nb.badgeId);
                  if (!def) return null;
                  return (
                    <div key={nb.badgeId} className="new-badge-chip">
                      <BadgeIcon icon={def.icon} accent={def.accent} unlocked />
                      <span>{def.titleRu}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <button type="button" className="btn-primary" onClick={onExit}>
            На главный экран
          </button>
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1 className="app-title" style={{ fontSize: 20 }}>День {day.key}</h1>
          <p className="app-subtitle">{MODE_LABELS[session.sessionMode]}</p>
        </div>
        <button type="button" className="link-btn" onClick={onExit}>
          Сохранить и выйти
        </button>
      </header>

      <main className="app-main" style={{ paddingBottom: 'calc(var(--safe-bottom) + 32px)' }}>
        {block !== 'readiness' && (
          <div className="chip-scroll">
            {(
              [
                ['warmup', 'Разминка'],
                ['strength', 'Силовая'],
                ['cardio', 'Кардио'],
                ['cooldown', 'Заминка'],
              ] as Array<[BlockKey, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className="chip"
                aria-pressed={block === k}
                onClick={() => setBlock(k)}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {/* --- 0. САМОЧУВСТВИЕ (нейтральное по полу) --- */}
        {block === 'readiness' && (
          <section className="card card--accent">
            <span className="pill pill--gold">Перед стартом</span>
            <h2 className="card-title">Как сегодня самочувствие?</h2>
            <p className="card-text">
              От этого зависит, предложит ли приложение обычный или мягкий щадящий режим.
            </p>
            <div className="choice-list">
              <button type="button" className="choice-card" onClick={() => selectReadiness('great')}>
                <strong>⚡ Есть силы</strong>
                <span>Обычная тренировка по плану</span>
              </button>
              <button type="button" className="choice-card" onClick={() => selectReadiness('ok')}>
                <strong>🙂 Нормально</strong>
                <span>Спокойно идём по плану</span>
              </button>
              <button type="button" className="choice-card" onClick={() => selectReadiness('tired')}>
                <strong>🌙 Усталость / мало сна</strong>
                <span>Держим веса без повышения, чуть меньше подходов и мягкое кардио</span>
              </button>
            </div>
            <button type="button" className="link-btn" style={{ alignSelf: 'center', marginTop: 4 }} onClick={() => selectReadiness(undefined)}>
              Пропустить
            </button>
          </section>
        )}

        {/* --- 1. РАЗМИНКА --- */}
        {block === 'warmup' && (
          <section className="card">
            <span className="pill pill--sky">Разминка (RAMP) · ~8–10 мин</span>
            <h2 className="card-title">Разогреваем суставы и мышцы</h2>
            <div className="check-list">
              {day.warmupIds.map((wid) => {
                const ex = getExerciseById(wid);
                const checked = !!warmChecked[wid];
                return (
                  <div key={wid} className={`check-row ${checked ? 'check-row--done' : ''}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => setWarmChecked((p) => ({ ...p, [wid]: !p[wid] }))}
                      aria-label={ex?.nameRu ?? wid}
                    />
                    <button
                      type="button"
                      className="check-text-btn"
                      onClick={() => ex && onOpenExercise(ex.id)}
                    >
                      <strong>{ex?.nameRu ?? wid}</strong>
                      <small>Нажмите, чтобы посмотреть технику ›</small>
                    </button>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setSession((prev) => ({ ...prev, warmupDone: true }));
                setBlock('strength');
              }}
            >
              К силовой части →
            </button>
          </section>
        )}

        {/* --- 2. СИЛОВАЯ ЧАСТЬ (без автотаймера) --- */}
        {block === 'strength' && currentLog && currentExDef && (
          <>
            <div className="chip-scroll">
              {session.exercises.map((ex, i) => {
                const hasDone = ex.sets.some((s) => s.completed);
                return (
                  <button
                    key={`${ex.exerciseId}-${i}`}
                    type="button"
                    className={`step-pill ${hasDone ? 'step-pill--done' : ''}`}
                    aria-pressed={i === activeExIdx}
                    onClick={() => setActiveExIdx(i)}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>

            <section className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div>
                  <span className="card-label">
                    Упражнение {activeExIdx + 1} из {session.exercises.length}
                  </span>
                  <h2 className="card-title">{currentExDef.nameRu}</h2>
                </div>
              </div>

              <ExerciseMedia exercise={currentExDef} />

              <div className="action-row">
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ minHeight: 44, fontSize: 15 }}
                  onClick={() => onOpenExercise(currentExDef.id)}
                >
                  Техника и заметка
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ minHeight: 44, fontSize: 15 }}
                  onClick={() => setSwapOpen(true)}
                >
                  Заменить
                </button>
              </div>

              {currentNote?.note && (
                <div className="machine-note-strip">
                  <strong>Настройки тренажёра:</strong> {currentNote.note}
                  {currentNote.weightStepKg ? ` · шаг ${formatWeightRu(currentNote.weightStepKg)} кг` : ''}
                </div>
              )}

              {progressionRec && (
                <div className="rec-box">
                  {progressionRec.messageRu}
                </div>
              )}

              <p className="card-text" style={{ fontSize: 13 }}>
                Цель: {currentPlanned?.repRange[0] ?? 12}–{currentPlanned?.repRange[1] ?? 15} повторений · {currentExDef.restHintRu}
              </p>

              {/* Гибкие подходы без автотаймера */}
              <div className="sets-header">
                <span>№</span>
                <span>Вес (кг)</span>
                <span>Повт.</span>
                <span>Ок</span>
              </div>
              <div className="sets-list">
                {currentLog.sets.map((s, si) => {
                  const key = `${activeExIdx}-${si}`;
                  const wDisplay =
                    weightInputs[key] !== undefined
                      ? weightInputs[key]
                      : s.weightKg === 0 && progressionRec?.action === 'first_time'
                        ? ''
                        : formatWeightRu(s.weightKg);
                  const rDisplay =
                    repsInputs[key] !== undefined ? repsInputs[key] : String(s.reps);
                  const step = currentNote?.weightStepKg ?? (currentExDef.defaultStepKg || 2.5);

                  return (
                    <div key={si} className={`set-row ${s.completed ? 'set-row--done' : ''}`}>
                      <span className="set-num">{si + 1}</span>
                      <div className="set-weight-wrap">
                        <button
                          type="button"
                          className="tiny-step"
                          aria-label="Уменьшить вес"
                          onClick={() => bumpWeight(activeExIdx, si, -step)}
                        >
                          −
                        </button>
                        <input
                          className="set-input"
                          type="text"
                          inputMode="decimal"
                          placeholder="0"
                          value={wDisplay}
                          onChange={(e) => updateSetField(activeExIdx, si, 'weight', e.target.value)}
                        />
                        <button
                          type="button"
                          className="tiny-step"
                          aria-label="Увеличить вес"
                          onClick={() => bumpWeight(activeExIdx, si, step)}
                        >
                          +
                        </button>
                      </div>
                      <input
                        className="set-input"
                        type="text"
                        inputMode="numeric"
                        value={rDisplay}
                        onChange={(e) => updateSetField(activeExIdx, si, 'reps', e.target.value)}
                      />
                      <button
                        type="button"
                        className="set-check"
                        aria-pressed={s.completed}
                        aria-label={`Отметить подход ${si + 1}`}
                        onClick={() => toggleSetDone(activeExIdx, si)}
                      >
                        {s.completed ? '✓' : ''}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="action-row">
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ minHeight: 42, fontSize: 14 }}
                  onClick={() => addSet(activeExIdx)}
                >
                  + Подход
                </button>
                {currentLog.sets.length > 1 && (
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ minHeight: 42, fontSize: 14 }}
                    onClick={() => removeLastSet(activeExIdx)}
                  >
                    − Убрать лишний
                  </button>
                )}
              </div>

              {/* Оценка сложности (5 смайликов с подписями, без гендера) */}
              <div className="field" style={{ marginTop: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span className="field-label">Насколько тяжело было?</span>
                  {profile.settings.showRirRpe && currentLog.emojiRating && (
                    <span className="pill pill--sky" style={{ fontSize: 12 }}>
                      RIR {ratingToRirRpe(currentLog.emojiRating).rirLabel} · RPE {ratingToRirRpe(currentLog.emojiRating).rpe}
                    </span>
                  )}
                </div>
                {showEmojiHint && (
                  <div className="detail-callout" style={{ fontSize: 13 }}>
                    Оценка помогает приложению аккуратно подобрать нагрузку на следующий раз.{' '}
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => {
                        setMetaFlag(EMOJI_HINT_KEY);
                        setShowEmojiHint(false);
                      }}
                    >
                      Понятно
                    </button>
                  </div>
                )}
                <div className="emoji-scale">
                  {DIFFICULTY_SCALE.map((item) => (
                    <button
                      key={item.rating}
                      type="button"
                      className="emoji-btn"
                      aria-pressed={currentLog.emojiRating === item.rating}
                      onClick={() => setEmojiRating(activeExIdx, item.rating)}
                    >
                      <span className="emoji-char">{item.emoji}</span>
                      <span className="emoji-label">{item.labelRu}</span>
                    </button>
                  ))}
                </div>
                {currentLog.emojiRating && (
                  <small className="card-text" style={{ fontSize: 13 }}>
                    {DIFFICULTY_SCALE[currentLog.emojiRating - 1].hintRu}
                  </small>
                )}
              </div>

              <div className="action-row" style={{ marginTop: 6 }}>
                {activeExIdx > 0 && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setActiveExIdx((i) => i - 1)}
                  >
                    ← Назад
                  </button>
                )}
                {activeExIdx < session.exercises.length - 1 ? (
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => setActiveExIdx((i) => i + 1)}
                  >
                    Следующее →
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => setBlock('cardio')}
                  >
                    К кардио →
                  </button>
                )}
              </div>
            </section>
          </>
        )}

        {/* --- 3. КАРДИО --- */}
        {block === 'cardio' && (
          <section className="card">
            <span className="pill pill--sky">Кардио · DDX Technogym</span>
            <h2 className="card-title">Завершающее кардио</h2>
            <div className="rec-box">{cardioSuggestion.messageRu}</div>

            <div className="chip-scroll">
              {CARDIO_MACHINES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="chip"
                  aria-pressed={cardio.machineId === m.id}
                  onClick={() => updateCardio({ machineId: m.id })}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="cardio-grid">
              <label className="field">
                <span className="field-label">Время (мин)</span>
                <input
                  className="input"
                  type="text"
                  inputMode="decimal"
                  value={String(cardio.minutes).replace('.', ',')}
                  onChange={(e) => {
                    const p = parseDecimalInput(e.target.value, { min: 0, max: 180 });
                    if (p.ok) updateCardio({ minutes: p.value });
                  }}
                />
              </label>
              <label className="field">
                <span className="field-label">Скорость (км/ч)</span>
                <input
                  className="input"
                  type="text"
                  inputMode="decimal"
                  placeholder="5,0"
                  value={cardio.speedKmh !== undefined ? String(cardio.speedKmh).replace('.', ',') : ''}
                  onChange={(e) => {
                    if (!e.target.value.trim()) {
                      updateCardio({ speedKmh: undefined });
                      return;
                    }
                    const p = parseDecimalInput(e.target.value, { min: 0, max: 30 });
                    if (p.ok) updateCardio({ speedKmh: p.value });
                  }}
                />
              </label>
              <label className="field">
                <span className="field-label">Наклон (%)</span>
                <input
                  className="input"
                  type="text"
                  inputMode="decimal"
                  placeholder="2"
                  value={cardio.inclinePct !== undefined ? String(cardio.inclinePct).replace('.', ',') : ''}
                  onChange={(e) => {
                    if (!e.target.value.trim()) {
                      updateCardio({ inclinePct: undefined });
                      return;
                    }
                    const p = parseDecimalInput(e.target.value, { min: 0, max: 25 });
                    if (p.ok) updateCardio({ inclinePct: p.value });
                  }}
                />
              </label>
              <label className="field">
                <span className="field-label">Дистанция (км)</span>
                <input
                  className="input"
                  type="text"
                  inputMode="decimal"
                  placeholder="1,8"
                  value={cardio.distanceKm !== undefined ? String(cardio.distanceKm).replace('.', ',') : ''}
                  onChange={(e) => {
                    if (!e.target.value.trim()) {
                      updateCardio({ distanceKm: undefined });
                      return;
                    }
                    const p = parseDecimalInput(e.target.value, { min: 0, max: 100 });
                    if (p.ok) updateCardio({ distanceKm: p.value });
                  }}
                />
              </label>
            </div>

            <div className="field">
              <span className="field-label">Насколько тяжело было кардио?</span>
              <div className="emoji-scale">
                {DIFFICULTY_SCALE.map((item) => (
                  <button
                    key={item.rating}
                    type="button"
                    className="emoji-btn"
                    aria-pressed={cardio.emojiRating === item.rating}
                    onClick={() => updateCardio({ emojiRating: item.rating })}
                  >
                    <span className="emoji-char">{item.emoji}</span>
                    <span className="emoji-label">{item.labelRu}</span>
                  </button>
                ))}
              </div>
            </div>

            <button type="button" className="btn-primary" onClick={() => setBlock('cooldown')}>
              К заминке →
            </button>
          </section>
        )}

        {/* --- 4. ЗАМИНКА --- */}
        {block === 'cooldown' && (
          <section className="card">
            <span className="pill pill--success">Заминка · ~5 мин</span>
            <h2 className="card-title">Спокойное завершение</h2>
            <div className="check-list">
              {day.cooldownIds.map((cid) => {
                const ex = getExerciseById(cid);
                const checked = !!coolChecked[cid];
                return (
                  <div key={cid} className={`check-row ${checked ? 'check-row--done' : ''}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => setCoolChecked((p) => ({ ...p, [cid]: !p[cid] }))}
                      aria-label={ex?.nameRu ?? cid}
                    />
                    <button
                      type="button"
                      className="check-text-btn"
                      onClick={() => ex && onOpenExercise(ex.id)}
                    >
                      <strong>{ex?.nameRu ?? cid}</strong>
                      <small>Нажмите, чтобы посмотреть технику ›</small>
                    </button>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              className="btn-primary"
              disabled={saving}
              onClick={handleFinishWorkout}
            >
              {saving ? 'Сохраняю...' : 'Завершить тренировку'}
            </button>
          </section>
        )}
      </main>

      {swapOpen && currentExDef && (
        <SwapSheet
          currentExercise={currentExDef}
          onSwap={handleSwap}
          onClose={() => setSwapOpen(false)}
        />
      )}
    </div>
  );
}
