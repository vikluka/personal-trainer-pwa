import { useMemo, useState } from 'react';
import { BADGE_DEFINITIONS } from '../data/achievements';
import { EXERCISE_CATALOG, getExerciseById } from '../data/catalog';
import { estimate1RM } from '../engine/analytics';
import { DIFFICULTY_SCALE } from '../engine/difficulty';
import {
  buildMonthlyReport,
  formatMonthTitleRu,
  getAvailableMonths,
} from '../engine/monthlyReport';
import { formatWeightRu } from '../engine/numberParser';
import type { Achievement, WorkoutSession } from '../storage/schemas';
import { BadgeIcon } from '../components/BadgeIcon';
import { SvgLineChart, type ChartPoint } from '../components/SvgLineChart';

type SubTab = 'overview' | 'badges' | 'monthly';

interface ProgressPageProps {
  completedSessions: WorkoutSession[];
  achievements: Achievement[];
}

function shortDateRu(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function ProgressPage({ completedSessions, achievements }: ProgressPageProps) {
  const [subTab, setSubTab] = useState<SubTab>('overview');
  const [showTonnageComp, setShowTonnageComp] = useState(true);
  const [metricMode, setMetricMode] = useState<'weight' | 'e1rm'>('weight');

  const exerciseNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const ex of EXERCISE_CATALOG.exercises) map[ex.id] = ex.nameRu;
    return map;
  }, []);

  const chronological = useMemo(
    () => [...completedSessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt)),
    [completedSessions]
  );

  // Упражнения, по которым уже есть история
  const loggedExerciseIds = useMemo(() => {
    const set = new Set<string>();
    for (const s of chronological) {
      for (const e of s.exercises) {
        if (e.sets.some((st) => st.completed && st.reps > 0)) set.add(e.exerciseId);
      }
    }
    return Array.from(set);
  }, [chronological]);

  const [selectedExId, setSelectedExId] = useState<string>('');
  const activeExId = loggedExerciseIds.includes(selectedExId)
    ? selectedExId
    : loggedExerciseIds[0] ?? '';

  const exercisePoints: ChartPoint[] = useMemo(() => {
    if (!activeExId) return [];
    const pts: ChartPoint[] = [];
    for (const s of chronological) {
      const match = s.exercises.find((e) => e.exerciseId === activeExId);
      if (!match) continue;
      const done = match.sets.filter((st) => st.completed && st.reps > 0);
      if (done.length === 0) continue;

      if (metricMode === 'weight') {
        const bestW = Math.max(...done.map((st) => st.weightKg));
        pts.push({ label: shortDateRu(s.startedAt), value: bestW });
      } else {
        const ests = done
          .map((st) => estimate1RM(st.weightKg, st.reps))
          .filter((v): v is number => v !== null);
        if (ests.length > 0) {
          pts.push({ label: shortDateRu(s.startedAt), value: Math.max(...ests) });
        }
      }
    }
    return pts;
  }, [activeExId, chronological, metricMode]);

  const cardioPoints: ChartPoint[] = useMemo(() => {
    return chronological
      .filter((s) => s.cardio && s.cardio.minutes > 0)
      .map((s) => ({
        label: shortDateRu(s.startedAt),
        value: s.cardio!.minutes,
      }));
  }, [chronological]);

  const currentMonthKey = new Date().toISOString().slice(0, 7);
  const availableMonths = useMemo(() => {
    const list = getAvailableMonths(completedSessions);
    if (!list.includes(currentMonthKey)) list.push(currentMonthKey);
    return list.sort();
  }, [completedSessions, currentMonthKey]);

  const [monthIdx, setMonthIdx] = useState(availableMonths.length - 1);
  const safeMonthIdx = Math.min(Math.max(0, monthIdx), availableMonths.length - 1);
  const selectedMonthKey = availableMonths[safeMonthIdx] ?? currentMonthKey;

  const monthlyReport = useMemo(
    () =>
      buildMonthlyReport({
        monthKey: selectedMonthKey,
        completedSessions,
        achievements,
        exerciseNames,
      }),
    [selectedMonthKey, completedSessions, achievements, exerciseNames]
  );

  const earnedMap = useMemo(() => {
    const map = new Map<string, Achievement>();
    for (const a of achievements) map.set(a.badgeId, a);
    return map;
  }, [achievements]);

  const totalHours = Math.round(
    (completedSessions.reduce((sum, s) => sum + (s.durationMin ?? 60), 0) / 60) * 10
  ) / 10;
  const thisMonthCount = completedSessions.filter((s) =>
    s.startedAt.startsWith(currentMonthKey)
  ).length;

  return (
    <>
      <div className="segmented" role="tablist" aria-label="Разделы прогресса">
        <button
          type="button"
          className="segmented-btn"
          role="tab"
          aria-pressed={subTab === 'overview'}
          onClick={() => setSubTab('overview')}
        >
          Обзор
        </button>
        <button
          type="button"
          className="segmented-btn"
          role="tab"
          aria-pressed={subTab === 'badges'}
          onClick={() => setSubTab('badges')}
        >
          Значки ({earnedMap.size}/15)
        </button>
        <button
          type="button"
          className="segmented-btn"
          role="tab"
          aria-pressed={subTab === 'monthly'}
          onClick={() => setSubTab('monthly')}
        >
          Месяц
        </button>
      </div>

      {/* --- ОБЗОР --- */}
      {subTab === 'overview' && (
        <>
          <div className="kpi-mini-grid">
            <div className="kpi-mini">
              <strong>{completedSessions.length}</strong>
              <span>Всего тренировок</span>
            </div>
            <div className="kpi-mini">
              <strong>{thisMonthCount}</strong>
              <span>В этом месяце</span>
            </div>
            <div className="kpi-mini">
              <strong>{formatWeightRu(totalHours)} ч</strong>
              <span>Времени в зале</span>
            </div>
          </div>

          <section className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span className="card-label">График по упражнению</span>
              <div className="chip-scroll">
                <button
                  type="button"
                  className="chip"
                  style={{ minHeight: 32, padding: '2px 10px', fontSize: 12 }}
                  aria-pressed={metricMode === 'weight'}
                  onClick={() => setMetricMode('weight')}
                >
                  Вес
                </button>
                <button
                  type="button"
                  className="chip"
                  style={{ minHeight: 32, padding: '2px 10px', fontSize: 12 }}
                  aria-pressed={metricMode === 'e1rm'}
                  onClick={() => setMetricMode('e1rm')}
                >
                  1RM
                </button>
              </div>
            </div>

            {loggedExerciseIds.length === 0 ? (
              <p className="card-text">
                Завершите первую тренировку — здесь появятся графики рабочего веса и расчётного максимума (1RM).
              </p>
            ) : (
              <>
                <select
                  className="input"
                  value={activeExId}
                  onChange={(e) => setSelectedExId(e.target.value)}
                  aria-label="Выбор упражнения"
                >
                  {loggedExerciseIds.map((id) => (
                    <option key={id} value={id}>
                      {getExerciseById(id)?.nameRu ?? id}
                    </option>
                  ))}
                </select>
                <SvgLineChart
                  points={exercisePoints}
                  unit="кг"
                  color="gold"
                  emptyText="Нужно хотя бы 2 тренировки с этим упражнением для графика"
                />
              </>
            )}
          </section>

          <section className="card">
            <span className="card-label">Кардио (длительность)</span>
            <SvgLineChart
              points={cardioPoints}
              unit="мин"
              color="sky"
              emptyText="Запишите хотя бы 2 кардио-сессии — здесь появится график"
            />
          </section>
        </>
      )}

      {/* --- ЗНАЧКИ (15 шт., не сгорают при паузе) --- */}
      {subTab === 'badges' && (
        <section className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <h2 className="card-title">Накопительные победы</h2>
            <span className="pill pill--gold">{earnedMap.size} из {BADGE_DEFINITIONS.length}</span>
          </div>
          <p className="card-text" style={{ fontSize: 14 }}>
            Значки не сгорают при пропусках или отпуске — каждая тренировка навсегда остаётся в копилке.
          </p>
          <div className="badges-grid">
            {BADGE_DEFINITIONS.map((b) => {
              const unlocked = earnedMap.get(b.id);
              return (
                <div
                  key={b.id}
                  className={`badge-card ${unlocked ? 'badge-card--on' : ''}`}
                >
                  <BadgeIcon icon={b.icon} accent={b.accent} unlocked={!!unlocked} />
                  <strong>{b.titleRu}</strong>
                  <small>{unlocked ? `Получен ${shortDateRu(unlocked.unlockedAt)}` : b.conditionRu}</small>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* --- ОТЧЁТ МЕСЯЦА --- */}
      {subTab === 'monthly' && (
        <>
          <section className="card card--accent">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="icon-close"
                disabled={safeMonthIdx <= 0}
                onClick={() => setMonthIdx((i) => Math.max(0, i - 1))}
                aria-label="Предыдущий месяц"
              >
                ‹
              </button>
              <div style={{ textAlign: 'center' }}>
                <span className="card-label">Отчёт месяца</span>
                <h2 className="card-title">{formatMonthTitleRu(selectedMonthKey)}</h2>
              </div>
              <button
                type="button"
                className="icon-close"
                disabled={safeMonthIdx >= availableMonths.length - 1}
                onClick={() => setMonthIdx((i) => Math.min(availableMonths.length - 1, i + 1))}
                aria-label="Следующий месяц"
              >
                ›
              </button>
            </div>

            <div className="kpi-mini-grid" style={{ marginTop: 8 }}>
              <div className="kpi-mini">
                <strong>{monthlyReport.workoutsCount}</strong>
                <span>Тренировок</span>
              </div>
              <div className="kpi-mini">
                <strong>{monthlyReport.totalMinutes} мин</strong>
                <span>Всего времени</span>
              </div>
              <div className="kpi-mini">
                <strong>{monthlyReport.totalSets}</strong>
                <span>Подходов</span>
              </div>
            </div>
          </section>

          <section className="card">
            <span className="card-label">Главные успехи</span>
            {monthlyReport.topImprovements.length === 0 ? (
              <p className="card-text">
                Как только по упражнениям накопится по 2+ тренировки за месяц, здесь появится топ-3 роста.
              </p>
            ) : (
              <div className="preview-list">
                {monthlyReport.topImprovements.map((imp) => (
                  <div key={imp.exerciseId} className="preview-row" style={{ cursor: 'default' }}>
                    <div style={{ flex: 1 }}>
                      <strong>{imp.nameRu}</strong>
                      <small>
                        {formatWeightRu(imp.startWeight)} кг → {formatWeightRu(imp.endWeight)} кг
                        {imp.deltaKg > 0 ? ` (+${formatWeightRu(imp.deltaKg)} кг)` : ` (+${imp.endReps - imp.startReps} повт.)`}
                      </small>
                    </div>
                    <span className="pill pill--success">Рост</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <span className="card-label">Тоннаж, кардио и ощущения</span>
            <div className="status-row">
              <span className="status-key">Поднято всего</span>
              <span className="status-val">
                {monthlyReport.totalTonnageKg > 0 ? `${formatWeightRu(monthlyReport.totalTonnageKg)} кг` : '—'}
              </span>
            </div>
            {monthlyReport.tonnageComparisonRu && (
              <label className="switch-row">
                <span style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                  {showTonnageComp ? monthlyReport.tonnageComparisonRu : 'Показать наглядное сравнение'}
                </span>
                <input
                  type="checkbox"
                  checked={showTonnageComp}
                  onChange={(e) => setShowTonnageComp(e.target.checked)}
                />
              </label>
            )}
            <div className="status-row">
              <span className="status-key">Кардио</span>
              <span className="status-val">
                {monthlyReport.cardioSessions > 0
                  ? `${monthlyReport.cardioMinutes} мин (${monthlyReport.cardioSessions} раз)`
                  : '—'}
              </span>
            </div>
            <div className="status-row">
              <span className="status-key">Средняя сложность</span>
              <span className="status-val">
                {monthlyReport.avgEmojiRating !== null
                  ? `${DIFFICULTY_SCALE[Math.min(4, Math.max(0, Math.round(monthlyReport.avgEmojiRating) - 1))].emoji} ${formatWeightRu(monthlyReport.avgEmojiRating)} / 5`
                  : '—'}
              </span>
            </div>
            <div className="status-row">
              <span className="status-key">Значков за месяц</span>
              <span className="status-val">{monthlyReport.badgesUnlocked.length}</span>
            </div>
          </section>

          <section className="card">
            <span className="card-label">Фокус на следующий месяц</span>
            <p className="card-text" style={{ color: 'var(--ink)' }}>
              {monthlyReport.nextMonthFocusRu}
            </p>
          </section>
        </>
      )}
    </>
  );
}
