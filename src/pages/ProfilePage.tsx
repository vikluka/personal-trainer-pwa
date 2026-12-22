import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  getCatalogIdGroups,
  getExerciseNameMap,
  VALID_EXERCISE_ID_SET,
} from '../data/catalog';
import type { ThemeMode } from '../design/theme';
import {
  buildAiMonthlyMarkdown,
  computeProgramDiff,
  makeBackupFilename,
  makeReportFilename,
  parseFullBackupJson,
  parseProgramUpdateJson,
  shareOrDownloadFile,
  shouldRemindBackup,
  type ProgramDiff,
} from '../engine/exportImport';
import { formatMonthTitleRu, getAvailableMonths } from '../engine/monthlyReport';
import type { StorageHealthStatus } from '../storage/db';
import {
  applyProgramUpdate,
  exportProfileBackupData,
  markProfileBackupCompleted,
  overwriteProfileFromBackup,
  restoreBackupAsNewProfile,
} from '../storage/exportImportStorage';
import type {
  Achievement,
  FullBackup,
  MachineNote,
  ProgramUpdate,
  TrainingProgram,
  UserProfile,
  WorkoutSession,
} from '../storage/schemas';
import { GOAL_LABELS, GYM_LABELS, LEVEL_LABELS } from '../utils/labels';
import { BackupRestoreSheet, ProgramDiffSheet } from '../components/ImportPreviewSheets';

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: 'dark', label: 'Тёмная' },
  { value: 'light', label: 'Светлая' },
  { value: 'system', label: 'Как в iPhone' },
];

function formatBackupDateRu(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate.slice(0, 10);
  return d.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

interface NoticeState {
  tone: 'success' | 'error' | 'info';
  text: string;
  details?: string[];
}

interface ProfilePageProps {
  profiles: UserProfile[];
  activeProfile: UserProfile | null;
  activeProgram: TrainingProgram | null;
  completedSessions: WorkoutSession[];
  achievements: Achievement[];
  machineNotes: Record<string, MachineNote>;
  themeMode: ThemeMode;
  storageStatus: StorageHealthStatus | null;
  swState: string;
  onSwitchProfile: (profile: UserProfile) => void;
  onAddProfile: () => void;
  onThemeChange: (mode: ThemeMode) => void;
  onToggleRir: (checked: boolean) => void;
  onProfileUpdated: (profile: UserProfile) => void;
  onDataChanged: (profileIdToSelect?: string) => Promise<void>;
}

export function ProfilePage({
  profiles,
  activeProfile,
  activeProgram,
  completedSessions,
  achievements,
  machineNotes,
  themeMode,
  storageStatus,
  swState,
  onSwitchProfile,
  onAddProfile,
  onThemeChange,
  onToggleRir,
  onProfileUpdated,
  onDataChanged,
}: ProfilePageProps) {
  const backupFileRef = useRef<HTMLInputElement>(null);
  const programFileRef = useRef<HTMLInputElement>(null);

  const availableMonths = useMemo(
    () => getAvailableMonths(completedSessions),
    [completedSessions]
  );
  const fallbackMonthKey = new Date().toISOString().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState<string>(
    availableMonths[availableMonths.length - 1] ?? fallbackMonthKey
  );
  const activeMonthKey =
    availableMonths.length > 0
      ? availableMonths.includes(selectedMonth)
        ? selectedMonth
        : availableMonths[availableMonths.length - 1]
      : fallbackMonthKey;

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  const [pendingProgram, setPendingProgram] = useState<{
    incoming: ProgramUpdate;
    diff: ProgramDiff;
  } | null>(null);
  const [pendingBackup, setPendingBackup] = useState<FullBackup | null>(null);

  const backupReminder = useMemo(
    () =>
      shouldRemindBackup({
        lastBackupAt: activeProfile?.settings.lastBackupAt,
        completedSessions,
      }),
    [activeProfile?.settings.lastBackupAt, completedSessions]
  );

  const exerciseNames = useMemo(() => getExerciseNameMap(), []);
  const catalogIdGroups = useMemo(() => getCatalogIdGroups(), []);

  const handleExportBackup = async () => {
    if (!activeProfile) return;
    setNotice(null);
    setBusyAction('backup_export');
    try {
      const backup = await exportProfileBackupData(activeProfile.id);
      const filename = makeBackupFilename(activeProfile.name, backup.exportedAt);
      const json = JSON.stringify(backup, null, 2);
      const outcome = await shareOrDownloadFile(filename, json, 'application/json');

      if (outcome === 'cancelled') {
        setNotice({ tone: 'info', text: 'Сохранение копии отменено.' });
      } else {
        const updated = await markProfileBackupCompleted(activeProfile.id, backup.exportedAt);
        if (updated) onProfileUpdated(updated);
        setNotice({
          tone: 'success',
          text:
            outcome === 'shared'
              ? `Копия «${filename}» передана в меню «Поделиться» и отмечена как свежая.`
              : `Файл «${filename}» сохранён. Храните его в «Файлы» или iCloud Drive.`,
        });
      }
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Не удалось создать резервную копию.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportMarkdown = async () => {
    if (!activeProfile) return;
    setNotice(null);
    setBusyAction('md_export');
    try {
      const md = buildAiMonthlyMarkdown({
        profile: activeProfile,
        activeProgram,
        monthKey: activeMonthKey,
        completedSessions,
        machineNotes,
        achievements,
        exerciseNames,
        catalogIdGroups,
      });
      const filename = makeReportFilename(activeProfile.name, activeMonthKey);
      const outcome = await shareOrDownloadFile(filename, md, 'text/markdown;charset=utf-8');
      if (outcome === 'cancelled') {
        setNotice({ tone: 'info', text: 'Сохранение отчёта отменено.' });
      } else {
        setNotice({
          tone: 'success',
          text:
            outcome === 'shared'
              ? `Отчёт «${filename}» передан в меню «Поделиться». В конце файла уже есть готовый промпт для ИИ.`
              : `Отчёт «${filename}» скачан. В конце файла уже есть готовый промпт для ИИ.`,
        });
      }
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Не удалось сформировать отчёт .md.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleProgramFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setNotice(null);
    try {
      const text = await file.text();
      const parsed = parseProgramUpdateJson(text, VALID_EXERCISE_ID_SET);
      if (!parsed.ok) {
        setNotice({ tone: 'error', text: parsed.errorRu, details: parsed.details });
        return;
      }
      const diff = computeProgramDiff(activeProgram, parsed.data, exerciseNames);
      setPendingProgram({ incoming: parsed.data, diff });
    } catch {
      setNotice({ tone: 'error', text: 'Не удалось прочитать выбранный файл программы.' });
    }
  };

  const handleBackupFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setNotice(null);
    try {
      const text = await file.text();
      const parsed = parseFullBackupJson(text);
      if (!parsed.ok) {
        setNotice({ tone: 'error', text: parsed.errorRu, details: parsed.details });
        return;
      }
      setPendingBackup(parsed.data);
    } catch {
      setNotice({ tone: 'error', text: 'Не удалось прочитать выбранный файл резервной копии.' });
    }
  };

  const handleConfirmProgramImport = async () => {
    if (!activeProfile || !pendingProgram) return;
    setBusyAction('program_apply');
    try {
      const res = await applyProgramUpdate(activeProfile.id, pendingProgram.incoming);
      setPendingProgram(null);
      await onDataChanged(activeProfile.id);
      setNotice({
        tone: 'success',
        text: `Программа «${res.newProgram.title}» активна. В архиве программ: ${res.archivedCount}. История тренировок сохранена.`,
      });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Не удалось применить новую программу.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreAsNew = async () => {
    if (!pendingBackup) return;
    setBusyAction('backup_restore');
    try {
      const res = await restoreBackupAsNewProfile(pendingBackup);
      setPendingBackup(null);
      await onDataChanged(res.profile.id);
      setNotice({
        tone: 'success',
        text: `Профиль «${res.profile.name}» восстановлен как новый и выбран активным.`,
      });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Не удалось восстановить резервную копию.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleOverwriteCurrent = async () => {
    if (!activeProfile || !pendingBackup) return;
    setBusyAction('backup_restore');
    try {
      const res = await overwriteProfileFromBackup(activeProfile.id, pendingBackup);
      setPendingBackup(null);
      await onDataChanged(res.profile.id);
      setNotice({
        tone: 'success',
        text: `Данные текущего профиля обновлены из копии «${res.profile.name}».`,
      });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Не удалось обновить профиль из копии.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <>
      <section className="card">
        <span className="card-label">Локальные профили (изолированы)</span>
        <div className="choice-list">
          {profiles.map((p) => (
            <button
              key={p.id}
              type="button"
              className="profile-item"
              aria-pressed={activeProfile?.id === p.id}
              onClick={() => onSwitchProfile(p)}
            >
              <div>
                <strong>
                  {p.name}, {p.age}
                </strong>
                <small>
                  {LEVEL_LABELS[p.level].title} · {GOAL_LABELS[p.goal]}
                </small>
              </div>
              {activeProfile?.id === p.id && <span className="pill pill--gold">Активен</span>}
            </button>
          ))}
        </div>
        <button type="button" className="btn-secondary" onClick={onAddProfile}>
          + Добавить профиль
        </button>
      </section>

      {activeProfile && (
        <section className="card">
          <span className="card-label">Резервные копии и обмен файлами</span>

          {backupReminder.needed && backupReminder.reasonRu && (
            <div className="reminder-box">
              <strong>Пора сохранить копию:</strong> {backupReminder.reasonRu}
            </div>
          )}

          {notice && (
            <div className={`notice-box notice-box--${notice.tone}`} role="status">
              <p className="notice-text">{notice.text}</p>
              {notice.details && notice.details.length > 0 && (
                <ul className="notice-details">
                  {notice.details.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div>
            <div className="status-row">
              <span className="status-key">Последняя копия</span>
              <span className="status-val">
                {activeProfile.settings.lastBackupAt
                  ? formatBackupDateRu(activeProfile.settings.lastBackupAt)
                  : 'Ещё не сохранялась'}
              </span>
            </div>
            <div className="status-row">
              <span className="status-key">Данных в профиле</span>
              <span className="status-val">
                {completedSessions.length} трен. · {achievements.length} значков
              </span>
            </div>
          </div>

          <button
            type="button"
            className="btn-primary"
            disabled={busyAction !== null}
            onClick={handleExportBackup}
          >
            {busyAction === 'backup_export'
              ? 'Готовлю файл…'
              : 'Сохранить резервную копию (.json)'}
          </button>

          {availableMonths.length > 1 && (
            <div className="field">
              <label className="field-label" htmlFor="export-month-select">
                Месяц для отчёта ИИ
              </label>
              <select
                id="export-month-select"
                className="input"
                value={activeMonthKey}
                onChange={(e) => setSelectedMonth(e.target.value)}
              >
                {availableMonths.map((mk) => (
                  <option key={mk} value={mk}>
                    {formatMonthTitleRu(mk)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            className="btn-secondary"
            disabled={busyAction !== null}
            onClick={handleExportMarkdown}
          >
            {busyAction === 'md_export'
              ? 'Формирую отчёт…'
              : `Отчёт для ИИ (.md) — ${formatMonthTitleRu(activeMonthKey)}`}
          </button>

          <div className="io-divider" />

          <input
            ref={programFileRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={handleProgramFileSelected}
          />
          <input
            ref={backupFileRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={handleBackupFileSelected}
          />

          <button
            type="button"
            className="btn-secondary"
            disabled={busyAction !== null}
            onClick={() => programFileRef.current?.click()}
          >
            Загрузить новую программу (.json)
          </button>

          <button
            type="button"
            className="btn-secondary"
            disabled={busyAction !== null}
            onClick={() => backupFileRef.current?.click()}
          >
            Восстановить из копии (.json)
          </button>

          <p className="card-text" style={{ fontSize: 13 }}>
            На iPhone открывается меню «Поделиться» — удобно сохранить прямо в «Файлы» / iCloud Drive или отправить в чат с ИИ.
          </p>
        </section>
      )}

      {activeProfile && (
        <section className="card">
          <span className="card-label">Настройки профиля</span>
          <div className="status-row">
            <span className="status-key">Зал</span>
            <span className="status-val">{GYM_LABELS[activeProfile.gymPreset].title}</span>
          </div>
          <label className="switch-row">
            <span>Показывать RIR/RPE рядом со смайликами</span>
            <input
              type="checkbox"
              checked={activeProfile.settings.showRirRpe}
              onChange={(e) => onToggleRir(e.target.checked)}
            />
          </label>
        </section>
      )}

      <section className="card">
        <span className="card-label">Оформление</span>
        <div className="segmented" role="group" aria-label="Выбор темы">
          {THEME_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className="segmented-btn"
              aria-pressed={themeMode === opt.value}
              onClick={() => onThemeChange(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <span className="card-label">Состояние хранилища на устройстве</span>
        <div className="status-row">
          <span className="status-key">Локальная база</span>
          <span className="status-val">
            {storageStatus === null
              ? 'Проверяется...'
              : storageStatus.dbReady
                ? `Готова (v${storageStatus.dbVersion})`
                : 'Ошибка'}
          </span>
        </div>
        <div className="status-row">
          <span className="status-key">Защита данных (persist)</span>
          <span className="status-val">
            {storageStatus?.persisted === true
              ? 'Включена'
              : storageStatus?.persisted === false
                ? 'Обычный режим'
                : 'Ожидание / браузер'}
          </span>
        </div>
        <div className="status-row">
          <span className="status-key">Офлайн-режим (SW)</span>
          <span className="status-val">{swState}</span>
        </div>
      </section>

      <section className="card">
        <span className="card-label">О приложении</span>
        <p className="card-text">
          «Персональный тренер» · локально на этом устройстве, без серверов и подписок.
        </p>
        <p className="card-text" style={{ fontSize: 13 }}>
          Иллюстрации упражнений:{' '}
          <a
            href="https://repdb.co"
            target="_blank"
            rel="nofollow noreferrer"
            style={{ color: 'var(--gold)' }}
          >
            Exercise data by RepDB (repdb.co)
          </a>
          . Шрифт: Onest (OFL).
        </p>
      </section>

      {pendingProgram && (
        <ProgramDiffSheet
          incoming={pendingProgram.incoming}
          diff={pendingProgram.diff}
          applying={busyAction === 'program_apply'}
          onConfirm={handleConfirmProgramImport}
          onCancel={() => setPendingProgram(null)}
        />
      )}

      {pendingBackup && (
        <BackupRestoreSheet
          backup={pendingBackup}
          activeProfileName={activeProfile?.name ?? null}
          restoring={busyAction === 'backup_restore'}
          onRestoreAsNew={handleRestoreAsNew}
          onOverwriteCurrent={handleOverwriteCurrent}
          onCancel={() => setPendingBackup(null)}
        />
      )}
    </>
  );
}
