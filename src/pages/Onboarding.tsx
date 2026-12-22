import { useState } from 'react';
import { DIFFICULTY_SCALE } from '../engine/difficulty';
import type { NewProfileInput } from '../storage/profiles';
import type { UserProfile } from '../storage/schemas';
import { GOAL_LABELS, GYM_LABELS, LEVEL_LABELS, LIMITATION_LABELS } from '../utils/labels';

interface OnboardingProps {
  currentTheme: UserProfile['settings']['theme'];
  onCancel?: () => void;
  onComplete: (input: NewProfileInput) => Promise<void>;
}

const TOTAL_STEPS = 5;

export function Onboarding({ currentTheme, onCancel, onComplete }: OnboardingProps) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [sex, setSex] = useState<UserProfile['sex']>('female');
  const [ageRaw, setAgeRaw] = useState('48');
  const [level, setLevel] = useState<UserProfile['level']>('zero');
  const [goal, setGoal] = useState<UserProfile['goal']>('weight_loss_habit');
  const [limitations, setLimitations] = useState<UserProfile['limitations']>(['none']);
  const [limitationNote, setLimitationNote] = useState('');
  const [frequencyPerWeek, setFrequencyPerWeek] = useState<2 | 3>(3);
  const [sessionMinutes, setSessionMinutes] = useState<45 | 60 | 80>(80);
  const [gymPreset, setGymPreset] = useState<UserProfile['gymPreset']>('ddx_technogym');
  const [showRirRpe, setShowRirRpe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const toggleLimitation = (item: UserProfile['limitations'][number]) => {
    if (item === 'none') {
      setLimitations(['none']);
      return;
    }
    setLimitations((prev) => {
      const withoutNone = prev.filter((x) => x !== 'none');
      const next = withoutNone.includes(item)
        ? withoutNone.filter((x) => x !== item)
        : [...withoutNone, item];
      return next.length === 0 ? ['none'] : next;
    });
  };

  const parsedAge = Number.parseInt(ageRaw, 10);

  const handleNext = () => {
    setError(null);
    if (step === 1) {
      if (!name.trim()) {
        setError('Напиши, как к тебе обращаться');
        return;
      }
      if (!Number.isFinite(parsedAge) || parsedAge < 14 || parsedAge > 100) {
        setError('Укажи возраст от 14 до 100 лет');
        return;
      }
    }
    setStep((s) => Math.min(TOTAL_STEPS, s + 1));
  };

  const handleFinish = async () => {
    setError(null);
    setSaving(true);
    try {
      await onComplete({
        name: name.trim(),
        sex,
        age: parsedAge,
        level,
        goal,
        limitations,
        limitationNote: limitationNote.trim() || undefined,
        frequencyPerWeek,
        sessionMinutes,
        gymPreset,
        theme: currentTheme,
        showRirRpe,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить профиль');
      setSaving(false);
    }
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1 className="app-title">Новый профиль</h1>
        </div>
        <p className="app-subtitle">Шаг {step} из {TOTAL_STEPS}</p>
      </header>

      <main className="app-main" style={{ paddingBottom: 'calc(var(--safe-bottom) + 32px)' }}>
        <div className="progress-bar" aria-hidden="true">
          <div
            className="progress-bar-fill"
            style={{ width: `${(step / TOTAL_STEPS) * 100}%` }}
          />
        </div>

        {step === 1 && (
          <section className="card">
            <span className="pill pill--gold">Знакомство</span>
            <h2 className="card-title">Как тебя зовут?</h2>
            <p className="card-text">
              Данные хранятся только на этом iPhone в отдельной изолированной папке профиля.
            </p>
            <label className="field">
              <span className="field-label">Имя</span>
              <input
                className="input"
                type="text"
                placeholder="Например, Наталья"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="given-name"
              />
            </label>
            <div className="field">
              <span className="field-label">Пол</span>
              <div className="segmented-2">
                <button
                  type="button"
                  className="segmented-btn"
                  aria-pressed={sex === 'female'}
                  onClick={() => setSex('female')}
                >
                  Женский
                </button>
                <button
                  type="button"
                  className="segmented-btn"
                  aria-pressed={sex === 'male'}
                  onClick={() => setSex('male')}
                >
                  Мужской
                </button>
              </div>
            </div>
            <label className="field">
              <span className="field-label">Возраст</span>
              <input
                className="input"
                type="text"
                inputMode="numeric"
                value={ageRaw}
                onChange={(e) => setAgeRaw(e.target.value.replace(/\D/g, '').slice(0, 3))}
                placeholder="48"
              />
            </label>
          </section>
        )}

        {step === 2 && (
          <section className="card">
            <span className="pill pill--gold">Уровень и цель</span>
            <h2 className="card-title">От чего отталкиваемся?</h2>
            <div className="choice-list">
              {(['zero', 'beginner', 'intermediate'] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  className="choice-card"
                  aria-pressed={level === key}
                  onClick={() => {
                    setLevel(key);
                    setShowRirRpe(key === 'intermediate');
                  }}
                >
                  <strong>{LEVEL_LABELS[key].title}</strong>
                  <span>{LEVEL_LABELS[key].hint}</span>
                </button>
              ))}
            </div>
            <div className="field" style={{ marginTop: 8 }}>
              <span className="field-label">Главная цель</span>
              <div className="choice-list">
                {(Object.keys(GOAL_LABELS) as Array<UserProfile['goal']>).map((key) => (
                  <button
                    key={key}
                    type="button"
                    className="choice-card"
                    aria-pressed={goal === key}
                    onClick={() => setGoal(key)}
                  >
                    <strong>{GOAL_LABELS[key]}</strong>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="card">
            <span className="pill pill--sky">Безопасность</span>
            <h2 className="card-title">Есть ли зоны, которые беречь?</h2>
            <p className="card-text">
              Если отметить ограничение, программа автоматически подставит более щадящие аналоги.
            </p>
            <div className="choice-list">
              {(Object.keys(LIMITATION_LABELS) as Array<UserProfile['limitations'][number]>).map(
                (key) => (
                  <button
                    key={key}
                    type="button"
                    className="choice-card"
                    aria-pressed={limitations.includes(key)}
                    onClick={() => toggleLimitation(key)}
                  >
                    <strong>{LIMITATION_LABELS[key]}</strong>
                  </button>
                )
              )}
            </div>
            <label className="field" style={{ marginTop: 8 }}>
              <span className="field-label">Заметка (по желанию)</span>
              <input
                className="input"
                type="text"
                placeholder="Например, сидячая работа, беречь поясницу"
                value={limitationNote}
                onChange={(e) => setLimitationNote(e.target.value)}
              />
            </label>
          </section>
        )}

        {step === 4 && (
          <section className="card">
            <span className="pill pill--gold">График и зал</span>
            <h2 className="card-title">Как удобно ходить?</h2>
            <div className="field">
              <span className="field-label">Раз в неделю (ротация А–Б–В без привязки к дням)</span>
              <div className="segmented-2">
                <button
                  type="button"
                  className="segmented-btn"
                  aria-pressed={frequencyPerWeek === 2}
                  onClick={() => setFrequencyPerWeek(2)}
                >
                  2 раза
                </button>
                <button
                  type="button"
                  className="segmented-btn"
                  aria-pressed={frequencyPerWeek === 3}
                  onClick={() => setFrequencyPerWeek(3)}
                >
                  3 раза
                </button>
              </div>
            </div>
            <div className="field">
              <span className="field-label">Время на одну тренировку (с разминкой и кардио)</span>
              <div className="segmented">
                {([45, 60, 80] as const).map((min) => (
                  <button
                    key={min}
                    type="button"
                    className="segmented-btn"
                    aria-pressed={sessionMinutes === min}
                    onClick={() => setSessionMinutes(min)}
                  >
                    {min === 45 ? '45–50 мин' : min === 60 ? '60 мин' : '60–80 мин'}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <span className="field-label">Твой зал</span>
              <div className="choice-list">
                {(Object.keys(GYM_LABELS) as Array<UserProfile['gymPreset']>).map((key) => (
                  <button
                    key={key}
                    type="button"
                    className="choice-card"
                    aria-pressed={gymPreset === key}
                    onClick={() => setGymPreset(key)}
                  >
                    <strong>{GYM_LABELS[key].title}</strong>
                    <span>{GYM_LABELS[key].hint}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {step === 5 && (
          <section className="card card--accent">
            <span className="pill pill--success">Всё готово</span>
            <h2 className="card-title">Проверь профиль и начни</h2>
            <div className="status-row">
              <span className="status-key">Имя / возраст</span>
              <span className="status-val">{name.trim()}, {parsedAge} лет</span>
            </div>
            <div className="status-row">
              <span className="status-key">Уровень</span>
              <span className="status-val">{LEVEL_LABELS[level].title}</span>
            </div>
            <div className="status-row">
              <span className="status-key">Цель</span>
              <span className="status-val">{GOAL_LABELS[goal]}</span>
            </div>
            <div className="status-row">
              <span className="status-key">График</span>
              <span className="status-val">{frequencyPerWeek}×/нед · до {sessionMinutes} мин</span>
            </div>
            <div className="status-row">
              <span className="status-key">Зал</span>
              <span className="status-val">{GYM_LABELS[gymPreset].title}</span>
            </div>

            <div className="field" style={{ marginTop: 10 }}>
              <span className="field-label">Как оценивать сложность (можно поменять в профиле)</span>
              <div className="emoji-mini-row">
                {DIFFICULTY_SCALE.map((d) => (
                  <div key={d.rating} className="emoji-mini">
                    <span>{d.emoji}</span>
                    <small>{d.labelRu}</small>
                  </div>
                ))}
              </div>
              <label className="switch-row">
                <span>Показывать цифры RIR/RPE рядом со смайликами</span>
                <input
                  type="checkbox"
                  checked={showRirRpe}
                  onChange={(e) => setShowRirRpe(e.target.checked)}
                />
              </label>
            </div>
          </section>
        )}

        {error && <p className="error-text" role="alert">{error}</p>}

        <div className="action-row">
          {step > 1 ? (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setStep((s) => s - 1)}
              disabled={saving}
            >
              Назад
            </button>
          ) : onCancel ? (
            <button type="button" className="btn-secondary" onClick={onCancel} disabled={saving}>
              Отмена
            </button>
          ) : null}

          {step < TOTAL_STEPS ? (
            <button type="button" className="btn-primary" onClick={handleNext}>
              Далее
            </button>
          ) : (
            <button type="button" className="btn-primary" onClick={handleFinish} disabled={saving}>
              {saving ? 'Создаю план...' : 'Создать профиль'}
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
