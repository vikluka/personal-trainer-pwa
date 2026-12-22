import { useCallback, useEffect, useState, type ReactElement } from 'react';
import {
  applyThemeMode,
  getStoredThemeMode,
  type ThemeMode,
} from '../design/theme';
import { getExerciseById } from '../data/catalog';
import { detectSoftReturn, isPlannedDeloadWeek } from '../engine/readiness';
import { inspectStorageHealth, type StorageHealthStatus } from '../storage/db';
import {
  createProfileWithStarterProgram,
  getActiveProfileId,
  getActiveProgramForProfile,
  listProfiles,
  setActiveProfileId,
  updateProfileSettings,
  type NewProfileInput,
} from '../storage/profiles';
import {
  getAchievementsForProfile,
  syncAchievementsForProfile,
} from '../storage/achievements';
import {
  completeSessionAndAdvance,
  deleteSessionDraft,
  getCompletedSessions,
  getInProgressSession,
  getMachineNotesForProfile,
  replaceExerciseInProgramDay,
  saveMachineNote,
  saveSessionDraft,
} from '../storage/workouts';
import type {
  Achievement,
  MachineNote,
  TrainingProgram,
  UserProfile,
  WorkoutSession,
} from '../storage/schemas';
import { Onboarding } from '../pages/Onboarding';
import { TodayPage } from '../pages/TodayPage';
import { ProgramPage } from '../pages/ProgramPage';
import { LibraryPage } from '../pages/LibraryPage';
import { ProgressPage } from '../pages/ProgressPage';
import { ProfilePage } from '../pages/ProfilePage';
import { WorkoutPage } from '../pages/WorkoutPage';
import { ExerciseDetailSheet } from '../components/ExerciseDetailSheet';
import {
  IconLibrary,
  IconProfile,
  IconProgram,
  IconProgress,
  IconToday,
} from '../components/Icons';

type TabKey = 'today' | 'program' | 'library' | 'progress' | 'profile';

interface TabConfig {
  key: TabKey;
  label: string;
  title: string;
  icon: () => ReactElement;
}

const TABS: TabConfig[] = [
  { key: 'today', label: 'Сегодня', title: 'Сегодня', icon: IconToday },
  { key: 'program', label: 'Программа', title: 'Программа', icon: IconProgram },
  { key: 'library', label: 'Справочник', title: 'Справочник', icon: IconLibrary },
  { key: 'progress', label: 'Прогресс', title: 'Прогресс', icon: IconProgress },
  { key: 'profile', label: 'Профиль', title: 'Профиль', icon: IconProfile },
];

export function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('today');
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => getStoredThemeMode());
  const [storageStatus, setStorageStatus] = useState<StorageHealthStatus | null>(null);
  const [swState, setSwState] = useState<string>('Проверяется...');

  const [booting, setBooting] = useState(true);
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [activeProfile, setActiveProfile] = useState<UserProfile | null>(null);
  const [activeProgram, setActiveProgram] = useState<TrainingProgram | null>(null);
  const [completedSessions, setCompletedSessions] = useState<WorkoutSession[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [draftSession, setDraftSession] = useState<WorkoutSession | null>(null);
  const [machineNotes, setMachineNotes] = useState<Record<string, MachineNote>>({});
  const [showOnboarding, setShowOnboarding] = useState(false);

  const [activeWorkout, setActiveWorkout] = useState<WorkoutSession | null>(null);
  const [reactiveDeloadAccepted, setReactiveDeloadAccepted] = useState(false);
  const [detailExerciseId, setDetailExerciseId] = useState<string | null>(null);

  const loadProfileData = useCallback(async (profile: UserProfile) => {
    const [prog, completed, draft, notes, badges] = await Promise.all([
      getActiveProgramForProfile(profile.id),
      getCompletedSessions(profile.id),
      getInProgressSession(profile.id),
      getMachineNotesForProfile(profile.id),
      getAchievementsForProfile(profile.id),
    ]);
    setActiveProgram(prog);
    setCompletedSessions(completed);
    setDraftSession(draft);
    setMachineNotes(notes);
    setAchievements(badges);
  }, []);

  const hydrate = useCallback(async () => {
    const all = await listProfiles();
    setProfiles(all);
    if (all.length === 0) {
      setActiveProfile(null);
      setActiveProgram(null);
      setShowOnboarding(true);
      setBooting(false);
      return;
    }

    const storedId = await getActiveProfileId();
    const chosen = all.find((p) => p.id === storedId) ?? all[0];
    setActiveProfile(chosen);
    await setActiveProfileId(chosen.id);
    setThemeMode(chosen.settings.theme);
    applyThemeMode(chosen.settings.theme);
    await loadProfileData(chosen);
    setShowOnboarding(false);
    setBooting(false);
  }, [loadProfileData]);

  useEffect(() => {
    applyThemeMode(themeMode);
    if (themeMode !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = () => applyThemeMode('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [themeMode]);

  useEffect(() => {
    let mounted = true;
    inspectStorageHealth().then((status) => {
      if (mounted) setStorageStatus(status);
    });
    hydrate().catch(() => {
      if (mounted) setBooting(false);
    });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (!mounted) return;
          if (reg?.active) setSwState('Активен (офлайн готов)');
          else if (reg) setSwState('Устанавливается...');
          else setSwState('Включается при сборке PWA');
        })
        .catch(() => {
          if (mounted) setSwState('Недоступен');
        });
    } else {
      setSwState('Не поддерживается');
    }

    return () => {
      mounted = false;
    };
  }, [hydrate]);

  const handleCompleteOnboarding = async (input: NewProfileInput) => {
    const { profile, program } = await createProfileWithStarterProgram(input);
    const updatedList = await listProfiles();
    setProfiles(updatedList);
    setActiveProfile(profile);
    setActiveProgram(program);
    setCompletedSessions([]);
    setAchievements([]);
    setDraftSession(null);
    setMachineNotes({});
    setThemeMode(profile.settings.theme);
    applyThemeMode(profile.settings.theme);
    setShowOnboarding(false);
    setActiveTab('today');
  };

  const handleSwitchProfile = async (profile: UserProfile) => {
    await setActiveProfileId(profile.id);
    setActiveProfile(profile);
    setThemeMode(profile.settings.theme);
    applyThemeMode(profile.settings.theme);
    await loadProfileData(profile);
    setActiveWorkout(null);
  };

  const handleThemeChange = async (mode: ThemeMode) => {
    setThemeMode(mode);
    applyThemeMode(mode);
    if (activeProfile) {
      const updated = await updateProfileSettings(activeProfile.id, { theme: mode });
      if (updated) {
        setActiveProfile(updated);
        setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      }
    }
  };

  const handleToggleRir = async (checked: boolean) => {
    if (!activeProfile) return;
    const updated = await updateProfileSettings(activeProfile.id, { showRirRpe: checked });
    if (updated) {
      setActiveProfile(updated);
      setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    }
  };

  const handleStartDay = (dayKey: 'A' | 'B' | 'C', acceptReactiveDeload = false) => {
    if (!activeProfile || !activeProgram) return;
    const day = activeProgram.days.find((d) => d.key === dayKey) ?? activeProgram.days[0];
    const nowIso = new Date().toISOString();
    const id =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? `sess-${crypto.randomUUID()}`
        : `sess-${Date.now()}`;

    const session: WorkoutSession = {
      id,
      profileId: activeProfile.id,
      programId: activeProgram.id,
      dayKey: day.key,
      dayTitle: day.title,
      status: 'in_progress',
      sessionMode: acceptReactiveDeload ? 'deload' : 'normal',
      startedAt: nowIso,
      warmupDone: false,
      cooldownDone: false,
      exercises: day.exercises.map((pe) => ({
        exerciseId: pe.exerciseId,
        sets: Array.from({ length: pe.targetSets }, () => ({
          weightKg: 0,
          reps: pe.repRange[0],
          completed: false,
        })),
      })),
    };
    setReactiveDeloadAccepted(acceptReactiveDeload);
    setDraftSession(session);
    setActiveWorkout(session);
  };

  const handleDraftChange = useCallback((sess: WorkoutSession) => {
    setDraftSession(sess);
    saveSessionDraft(sess).catch(() => {});
  }, []);

  const handleFinishWorkout = async (
    session: WorkoutSession
  ): Promise<{ session: WorkoutSession; newlyUnlocked: Achievement[] }> => {
    if (!activeProfile || !activeProgram) return { session, newlyUnlocked: [] };
    const result = await completeSessionAndAdvance(
      session,
      activeProfile.id,
      activeProgram.days.length
    );
    const updatedCompleted = [result.session, ...completedSessions];
    const badgeSync = await syncAchievementsForProfile(activeProfile.id, updatedCompleted);

    setActiveProfile(result.profile);
    setProfiles((prev) => prev.map((p) => (p.id === result.profile.id ? result.profile : p)));
    setCompletedSessions(updatedCompleted);
    setAchievements(badgeSync.all);
    setDraftSession(null);
    return { session: result.session, newlyUnlocked: badgeSync.newlyUnlocked };
  };

  const handleDiscardDraft = async () => {
    if (!draftSession) return;
    await deleteSessionDraft(draftSession.id);
    setDraftSession(null);
  };

  const handleSaveNote = async (exerciseId: string, note: string, weightStepKg?: number) => {
    if (!activeProfile) return;
    const saved = await saveMachineNote(activeProfile.id, exerciseId, note, weightStepKg);
    setMachineNotes((prev) => ({ ...prev, [exerciseId]: saved }));
  };

  const handleSwapInProgram = async (oldId: string, newId: string) => {
    if (!activeProgram || !activeWorkout) return;
    const updated = await replaceExerciseInProgramDay(
      activeProgram.id,
      activeWorkout.dayKey,
      oldId,
      newId
    );
    setActiveProgram(updated);
  };

  if (booting) {
    return (
      <div className="app-shell">
        <main className="app-main" style={{ justifyContent: 'center', alignItems: 'center' }}>
          <p className="card-text">Загружаю профиль…</p>
        </main>
      </div>
    );
  }

  if (showOnboarding) {
    return (
      <Onboarding
        currentTheme={themeMode}
        onCancel={activeProfile ? () => setShowOnboarding(false) : undefined}
        onComplete={handleCompleteOnboarding}
      />
    );
  }

  const detailExercise = detailExerciseId ? getExerciseById(detailExerciseId) : undefined;

  // Активный экран тренировки (поверх вкладок, без автотаймера)
  if (activeWorkout && activeProfile && activeProgram) {
    const softReturn = detectSoftReturn(completedSessions, activeWorkout.startedAt);
    const completedInProgram = completedSessions.filter((s) => s.programId === activeProgram.id).length;
    const plannedDeload = isPlannedDeloadWeek(
      activeProgram,
      completedInProgram,
      activeProfile.frequencyPerWeek
    );

    return (
      <>
        <WorkoutPage
          profile={activeProfile}
          program={activeProgram}
          initialSession={activeWorkout}
          completedSessions={completedSessions}
          machineNotes={machineNotes}
          softReturnActive={softReturn.active}
          softReturnReductionPct={softReturn.reductionPct}
          plannedDeload={plannedDeload}
          acceptReactiveDeload={reactiveDeloadAccepted}
          onDraftChange={handleDraftChange}
          onFinish={handleFinishWorkout}
          onSwapInProgram={handleSwapInProgram}
          onOpenExercise={(id) => setDetailExerciseId(id)}
          onExit={() => {
            setActiveWorkout(null);
            setReactiveDeloadAccepted(false);
          }}
        />
        {detailExercise && (
          <ExerciseDetailSheet
            exercise={detailExercise}
            machineNote={machineNotes[detailExercise.id]}
            onSaveNote={handleSaveNote}
            onSelectExercise={(id) => setDetailExerciseId(id)}
            onClose={() => setDetailExerciseId(null)}
          />
        )}
      </>
    );
  }

  const currentTab = TABS.find((t) => t.key === activeTab) ?? TABS[0];

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1 className="app-title">{currentTab.title}</h1>
        </div>
        <p className="app-subtitle">{activeProfile?.name ?? 'Тренер'}</p>
      </header>

      <main className="app-main">
        {activeTab === 'today' && activeProfile && activeProgram && (
          <TodayPage
            profile={activeProfile}
            program={activeProgram}
            completedSessions={completedSessions}
            draftSession={draftSession}
            onStartDay={handleStartDay}
            onResumeDraft={() => draftSession && setActiveWorkout(draftSession)}
            onDiscardDraft={handleDiscardDraft}
            onOpenExercise={(id) => setDetailExerciseId(id)}
          />
        )}

        {activeTab === 'program' && activeProfile && activeProgram && (
          <ProgramPage
            profile={activeProfile}
            program={activeProgram}
            completedSessions={completedSessions}
            onOpenExercise={(id) => setDetailExerciseId(id)}
          />
        )}

        {activeTab === 'library' && (
          <LibraryPage onOpenExercise={(id) => setDetailExerciseId(id)} />
        )}

        {activeTab === 'progress' && (
          <ProgressPage
            completedSessions={completedSessions}
            achievements={achievements}
          />
        )}

        {activeTab === 'profile' && (
          <ProfilePage
            profiles={profiles}
            activeProfile={activeProfile}
            activeProgram={activeProgram}
            completedSessions={completedSessions}
            achievements={achievements}
            machineNotes={machineNotes}
            themeMode={themeMode}
            storageStatus={storageStatus}
            swState={swState}
            onSwitchProfile={handleSwitchProfile}
            onAddProfile={() => setShowOnboarding(true)}
            onThemeChange={handleThemeChange}
            onToggleRir={handleToggleRir}
            onProfileUpdated={(updated) => {
              setActiveProfile(updated);
              setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
            }}
            onDataChanged={async (profileIdToSelect) => {
              if (profileIdToSelect) {
                await setActiveProfileId(profileIdToSelect);
              }
              await hydrate();
            }}
          />
        )}
      </main>

      <nav className="bottom-nav" aria-label="Основная навигация">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = tab.key === activeTab;
          return (
            <button
              key={tab.key}
              type="button"
              className="nav-btn"
              aria-current={active ? 'page' : undefined}
              onClick={() => setActiveTab(tab.key)}
            >
              <Icon />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {detailExercise && (
        <ExerciseDetailSheet
          exercise={detailExercise}
          machineNote={machineNotes[detailExercise.id]}
          onSaveNote={handleSaveNote}
          onSelectExercise={(id) => setDetailExerciseId(id)}
          onClose={() => setDetailExerciseId(null)}
        />
      )}
    </div>
  );
}
