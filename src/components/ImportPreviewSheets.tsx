import { useState } from 'react';
import type { FullBackup, ProgramUpdate } from '../storage/schemas';
import type { ProgramDiff } from '../engine/exportImport';

interface ProgramDiffSheetProps {
  incoming: ProgramUpdate;
  diff: ProgramDiff;
  applying: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ProgramDiffSheet({
  incoming,
  diff,
  applying,
  onConfirm,
  onCancel,
}: ProgramDiffSheetProps) {
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label="Предпросмотр новой программы">
      <div className="sheet">
        <div className="sheet-head">
          <div>
            <span className="card-label">Предпросмотр импорта программы</span>
            <h2 className="card-title">{incoming.title}</h2>
          </div>
          <button
            type="button"
            className="icon-close"
            onClick={onCancel}
            aria-label="Закрыть предпросмотр"
          >
            ✕
          </button>
        </div>

        <div className="detail-meta">
          <span>
            Месяц <strong>{incoming.monthNumber}</strong> · Недель: <strong>{incoming.weeksPlanned}</strong>
            {incoming.deloadWeek ? (
              <>
                {' '}· Разгрузка на <strong>{incoming.deloadWeek}-й</strong> нед.
              </>
            ) : null}
          </span>
          <span>
            Статус после применения: старая программа уйдёт в архив, новая станет активной.
          </span>
        </div>

        <div className="diff-stats-row">
          <span className="pill pill--success">+ {diff.addedCount} доб.</span>
          <span className="pill pill--gold">~ {diff.changedCount} изм.</span>
          <span className="pill pill--red">− {diff.removedCount} убр.</span>
          <span className="pill">= {diff.unchangedCount} без изм.</span>
        </div>

        <div className="detail-callout">
          <strong>История в безопасности:</strong> выполненные тренировки, заметки к тренажёрам и открытые значки останутся нетронутыми.
        </div>

        <div className="diff-days-list">
          {diff.days.map((day) => (
            <div key={day.dayKey} className="diff-day-card">
              <div className="roadmap-top">
                <strong>
                  День {day.dayKey}: {day.titleRu}
                </strong>
                {day.isNewDay && <span className="pill pill--success">Новый</span>}
                {day.isRemovedDay && <span className="pill pill--red">Архив</span>}
              </div>

              {day.cardioChangeRu && (
                <div className="diff-cardio-line">Кардио: {day.cardioChangeRu}</div>
              )}

              {day.exercises.length === 0 ? (
                <p className="card-text" style={{ fontSize: 13 }}>
                  Упражнения без изменений ({day.unchangedCount}).
                </p>
              ) : (
                <div className="diff-ex-list">
                  {day.exercises.map((item) => (
                    <div
                      key={`${day.dayKey}-${item.kind}-${item.exerciseId}`}
                      className={`diff-ex-row diff-ex-row--${item.kind}`}
                    >
                      <span className="diff-sign" aria-hidden="true">
                        {item.kind === 'added' ? '+' : item.kind === 'removed' ? '−' : '~'}
                      </span>
                      <div className="diff-ex-body">
                        <strong>{item.nameRu}</strong>
                        <small>{item.summaryRu}</small>
                      </div>
                    </div>
                  ))}
                  {day.unchangedCount > 0 && (
                    <div className="diff-unchanged-note">
                      Без изменений в этом дне: {day.unchangedCount} упр.
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="action-row">
          <button
            type="button"
            className="btn-secondary"
            disabled={applying}
            onClick={onCancel}
          >
            Отмена
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={applying}
            onClick={onConfirm}
          >
            {applying ? 'Применяю…' : 'Применить программу'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface BackupRestoreSheetProps {
  backup: FullBackup;
  activeProfileName: string | null;
  restoring: boolean;
  onRestoreAsNew: () => void;
  onOverwriteCurrent: () => void;
  onCancel: () => void;
}

export function BackupRestoreSheet({
  backup,
  activeProfileName,
  restoring,
  onRestoreAsNew,
  onOverwriteCurrent,
  onCancel,
}: BackupRestoreSheetProps) {
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const completedCount = backup.sessions.filter((s) => s.status === 'completed').length;
  const exportDate = backup.exportedAt.slice(0, 10);

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label="Восстановление из резервной копии">
      <div className="sheet">
        <div className="sheet-head">
          <div>
            <span className="card-label">Проверка резервной копии (.json)</span>
            <h2 className="card-title">{backup.profile.name}, {backup.profile.age}</h2>
          </div>
          <button
            type="button"
            className="icon-close"
            onClick={onCancel}
            aria-label="Закрыть восстановление"
          >
            ✕
          </button>
        </div>

        <div className="detail-meta">
          <span>
            Дата файла: <strong>{exportDate}</strong> · Версия схемы: <strong>v{backup.schemaVersion}</strong>
          </span>
        </div>

        <div className="kpi-mini-grid">
          <div className="kpi-mini">
            <strong>{completedCount}</strong>
            <span>тренировок</span>
          </div>
          <div className="kpi-mini">
            <strong>{backup.programs.length}</strong>
            <span>программ</span>
          </div>
          <div className="kpi-mini">
            <strong>{backup.achievements.length}</strong>
            <span>значков</span>
          </div>
        </div>

        <div className="detail-callout">
          <strong>Самый безопасный вариант:</strong> «Восстановить как новый профиль». Текущие профили на устройстве останутся нетронутыми.
        </div>

        <button
          type="button"
          className="btn-primary"
          disabled={restoring}
          onClick={onRestoreAsNew}
        >
          {restoring ? 'Восстанавливаю…' : 'Восстановить как новый профиль'}
        </button>

        {activeProfileName && (
          <div className="overwrite-box">
            <label className="switch-row">
              <span>Заменить данные текущего профиля «{activeProfileName}»</span>
              <input
                type="checkbox"
                checked={confirmOverwrite}
                onChange={(e) => setConfirmOverwrite(e.target.checked)}
              />
            </label>
            {confirmOverwrite && (
              <button
                type="button"
                className="btn-danger"
                disabled={restoring}
                onClick={onOverwriteCurrent}
              >
                {restoring ? 'Заменяю…' : `Подтвердить замену «${activeProfileName}»`}
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          className="btn-secondary"
          disabled={restoring}
          onClick={onCancel}
        >
          Отмена
        </button>
      </div>
    </div>
  );
}
