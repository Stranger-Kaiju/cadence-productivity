import { useCallback, useEffect, useMemo, useState } from 'react';
import { BellRing, Sparkles, X } from 'lucide-react';
import { AppFooter } from './components/AppFooter.jsx';
import { CalendarView } from './components/CalendarView.jsx';
import { HabitTracker } from './components/HabitTracker.jsx';
import { Header } from './components/Header.jsx';
import { NavBar } from './components/NavBar.jsx';
import { StreakAlertBanner } from './components/StreakAlertBanner.jsx';
import { TodaysFocus } from './components/TodaysFocus.jsx';
import { TodoList } from './components/TodoList.jsx';
import { UpdateBanner } from './components/UpdateBanner.jsx';
import { CollegeHub } from './features/college/CollegeHub.jsx';
import { WelcomeOnboarding } from './features/onboarding/WelcomeOnboarding.jsx';
import { RewardsHub } from './features/rewards/RewardsHub.jsx';
import { SyncModal } from './features/sync/SyncModal.jsx';
import { useAppUpdater } from './hooks/useAppUpdater.js';
import { useNotifications } from './hooks/useNotifications.js';
import { usePwaInstall } from './hooks/usePwaInstall.js';
import {
  ASSESSMENT_KIND_META,
  computeOverallAttendance,
  getUnresolvedAbsences,
  makeAttendanceKey,
} from './utils/college.js';
import { getLocalDateStr } from './utils/date.js';
import {
  STREAK_FREEZE_COST,
  evaluateNewBadges,
  getLevelProgress,
  grantActionReward,
  revokeActionReward,
} from './utils/rewards.js';
import {
  buildDemoWorkspaceData,
  createId,
  loadInitialAppState,
  resetWorkspaceStorage,
  saveAssessments,
  saveAttendance,
  saveCourses,
  saveEvents,
  saveHabits,
  savePrefs,
  saveRewards,
  saveTasks,
} from './utils/storage.js';
import {
  applyFreezeToHabit,
  applyQuitRelapse,
  computeQuitStreaks,
  getHabitStats,
  getUncheckedHabitsForProtection,
  toggleBuildCheckIn,
} from './utils/streaks.js';
import {
  applyDecodedSyncData,
  applyMergedSyncData,
  clearSyncHashFromUrl,
  decodeDirectQrSyncHash,
  decodeSyncInput,
  formatMergeSummaryMessage,
} from './utils/sync.js';
import { parsePairHash } from './utils/p2pSync.js';

function syncQuitLongestStreaks(habits, todayStr) {
  let changed = false;
  const synced = habits.map((habit) => {
    if (habit.type !== 'quit') return habit;
    const { longestStreak } = computeQuitStreaks(habit, todayStr);
    if (longestStreak > (habit.longestStreak || 0)) {
      changed = true;
      return { ...habit, longestStreak };
    }
    return habit;
  });
  return { synced, changed };
}

export function App() {
  const [initial] = useState(() => loadInitialAppState());
  const [todayStr, setTodayStr] = useState(() => getLocalDateStr());

  const [habits, setHabits] = useState(() => {
    const { synced } = syncQuitLongestStreaks(initial.habits, getLocalDateStr());
    return synced;
  });
  const [tasks, setTasks] = useState(initial.tasks);
  const [events, setEvents] = useState(initial.events);
  const [courses, setCourses] = useState(initial.courses);
  const [attendance, setAttendance] = useState(initial.attendance);
  const [assessments, setAssessments] = useState(initial.assessments);
  const [rewards, setRewards] = useState(initial.rewards);
  const [prefs, setPrefs] = useState(initial.prefs);

  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [incomingPair, setIncomingPair] = useState(null);
  const [pendingSyncBanner, setPendingSyncBanner] = useState(null);
  const [rewardToast, setRewardToast] = useState(null);

  // Check for incoming #sync=..., #syncz=... (Direct QR), or live #pair=... link on startup
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.location.hash.startsWith('#pair=')) {
      const parsed = parsePairHash(window.location.hash);
      if (parsed) {
        setIncomingPair(parsed);
        setSyncModalOpen(true);
      }
      return;
    }
    if (window.location.hash.startsWith('#syncz=')) {
      decodeDirectQrSyncHash(window.location.hash)
        .then((decoded) => setPendingSyncBanner(decoded))
        .catch(() => clearSyncHashFromUrl());
      return;
    }
    if (window.location.hash.startsWith('#sync=')) {
      try {
        const raw = decodeURIComponent(window.location.hash.slice('#sync='.length));
        const decoded = decodeSyncInput(raw);
        setPendingSyncBanner(decoded);
      } catch {
        clearSyncHashFromUrl();
      }
    }
  }, []);

  // Sync dark mode & dynamic reward accent on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (prefs.darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    root.setAttribute('data-accent', rewards?.activeTheme || 'indigo');
  }, [prefs.darkMode, rewards?.activeTheme]);

  // Persist modules to localStorage
  useEffect(() => saveHabits(habits), [habits]);
  useEffect(() => saveTasks(tasks), [tasks]);
  useEffect(() => saveEvents(events), [events]);
  useEffect(() => saveCourses(courses), [courses]);
  useEffect(() => saveAttendance(attendance), [attendance]);
  useEffect(() => saveAssessments(assessments), [assessments]);
  useEffect(() => saveRewards(rewards), [rewards]);
  useEffect(() => savePrefs(prefs), [prefs]);

  const showRewardFeedback = useCallback((message) => {
    setRewardToast({ id: Date.now(), message });
    setTimeout(() => {
      setRewardToast((curr) => (curr && Date.now() - curr.id >= 2600 ? null : curr));
    }, 2800);
  }, []);

  // Evaluate milestone badges whenever core stats shift
  useEffect(() => {
    const maxHabitStreak = habits.reduce(
      (max, h) => Math.max(max, getHabitStats(h, todayStr).longestStreak),
      0
    );
    const overallAtt = computeOverallAttendance(courses, attendance);
    const completedAssessments = assessments.filter(
      (a) => a.status === 'completed'
    ).length;
    const level = getLevelProgress(rewards.xp).level;

    const { rewards: nextRewards, newlyUnlocked } = evaluateNewBadges(rewards, {
      maxHabitStreak,
      level,
      presentCount: overallAtt.totalPresent,
      overallAttendancePct: overallAtt.overallPct,
      completedAssessments,
    });

    if (newlyUnlocked.length > 0) {
      setRewards(nextRewards);
      showRewardFeedback(
        `Badge Unlocked: ${newlyUnlocked[0].title} (+${newlyUnlocked[0].bonusGems} Gems)`
      );
    }
  }, [habits, courses, attendance, assessments, rewards, todayStr, showRewardFeedback]);

  const handleDayChange = useCallback((nextTodayStr) => {
    setTodayStr(nextTodayStr);
    setHabits((prev) => {
      const { synced, changed } = syncQuitLongestStreaks(prev, nextTodayStr);
      return changed ? synced : prev;
    });
  }, []);

  const { permission, now, requestPermission, lastAlertToast, dismissToast } =
    useNotifications({
      habits,
      events,
      courses,
      attendance,
      assessments,
      onDayChange: handleDayChange,
    });

  const { canInstall, isInstalled, promptInstall } = usePwaInstall();
  const updater = useAppUpdater();

  // Support PWA manifest app shortcuts (?tab=overview|college|habits|calendar)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get('tab');
    if (['overview', 'college', 'habits', 'calendar'].includes(requestedTab)) {
      setPrefs((p) => (p.activeTab === requestedTab ? p : { ...p, activeTab: requestedTab }));
      params.delete('tab');
      const nextSearch = params.toString();
      window.history.replaceState(
        null,
        '',
        window.location.pathname + (nextSearch ? `?${nextSearch}` : '') + window.location.hash
      );
    }
  }, []);

  const uncheckedAtProtection = useMemo(
    () => getUncheckedHabitsForProtection(habits, todayStr, now),
    [habits, todayStr, now]
  );

  const overallAttendance = useMemo(
    () => computeOverallAttendance(courses, attendance),
    [courses, attendance]
  );

  const unresolvedAbsences = useMemo(
    () => getUnresolvedAbsences(attendance, courses),
    [attendance, courses]
  );

  const applyRewardDelta = useCallback(
    (actionKey, xp, gems, label) => {
      setRewards((prev) => {
        const { rewards: next, deltaXp, deltaGems } = grantActionReward(
          prev,
          actionKey,
          xp,
          gems
        );
        if (deltaXp > 0) {
          showRewardFeedback(`${label}: +${deltaXp} XP · +${deltaGems} Gems`);
        }
        return next;
      });
    },
    [showRewardFeedback]
  );

  // Habit handlers
  const handleAddHabit = (payload) => {
    const nowIso = new Date().toISOString();
    const newHabit =
      payload.type === 'quit'
        ? {
            id: createId('hab'),
            title: payload.title,
            type: 'quit',
            reminderTime: payload.reminderTime || '20:00',
            createdAt: todayStr,
            updatedAt: nowIso,
            streakStartDate: payload.streakStartDate || todayStr,
            lastRelapsedDate: null,
            relapsedDates: [],
            longestStreak: payload.initialLongest || 1,
          }
        : {
            id: createId('hab'),
            title: payload.title,
            type: 'build',
            reminderTime: payload.reminderTime || '09:00',
            createdAt: todayStr,
            updatedAt: nowIso,
            completedDates: [],
            frozenDates: [],
            longestStreak: 0,
          };

    setHabits((prev) => [newHabit, ...prev]);
  };

  const handleUpdateHabit = (id, updates) => {
    const nowIso = new Date().toISOString();
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== id) return h;
        const next = { ...h, ...updates, updatedAt: nowIso };
        if (updates.type && updates.type !== h.type) {
          if (updates.type === 'quit') {
            return {
              ...next,
              streakStartDate: todayStr,
              lastRelapsedDate: null,
              relapsedDates: [],
              longestStreak: Math.max(h.longestStreak || 0, 1),
            };
          }
          return {
            ...next,
            completedDates: Array.isArray(h.completedDates) ? h.completedDates : [],
            frozenDates: Array.isArray(h.frozenDates) ? h.frozenDates : [],
          };
        }
        return next;
      })
    );
  };

  const handleDeleteHabit = (id) => {
    setHabits((prev) => prev.filter((h) => h.id !== id));
  };

  const handleToggleBuildHabit = (id) => {
    const target = habits.find((h) => h.id === id);
    if (!target) return;
    const wasDone = Array.isArray(target.completedDates) && target.completedDates.includes(todayStr);

    const nowIso = new Date().toISOString();
    setHabits((prev) =>
      prev.map((h) => (h.id === id ? { ...toggleBuildCheckIn(h, todayStr), updatedAt: nowIso } : h))
    );

    const rewardKey = `habit:${id}:${todayStr}`;
    if (!wasDone) {
      applyRewardDelta(rewardKey, 20, 5, 'Habit Checked In');
    } else {
      setRewards((prev) => revokeActionReward(prev, rewardKey));
    }
  };

  const handleRelapseQuitHabit = (id) => {
    const nowIso = new Date().toISOString();
    setHabits((prev) =>
      prev.map((h) => (h.id === id ? { ...applyQuitRelapse(h, todayStr), updatedAt: nowIso } : h))
    );
  };

  const handleFreezeHabit = (habitId, dateStr) => {
    if ((rewards.streakFreezes || 0) <= 0) return;
    const nowIso = new Date().toISOString();
    setHabits((prev) =>
      prev.map((h) => (h.id === habitId ? { ...applyFreezeToHabit(h, dateStr, todayStr), updatedAt: nowIso } : h))
    );
    setRewards((prev) => ({
      ...prev,
      streakFreezes: Math.max(0, (prev.streakFreezes || 0) - 1),
    }));
    showRewardFeedback('Streak Freeze applied! Yesterday protected.');
  };

  // Task handlers
  const handleAddTask = ({ title, priority, dueDate }) => {
    const nowIso = new Date().toISOString();
    setTasks((prev) => [
      {
        id: createId('task'),
        title,
        priority: priority || 'medium',
        dueDate: dueDate || '',
        completed: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      ...prev,
    ]);
  };

  const handleUpdateTask = (id, updates) => {
    const nowIso = new Date().toISOString();
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...updates, updatedAt: nowIso } : t)));
  };

  const handleToggleTask = (id) => {
    const target = tasks.find((t) => t.id === id);
    if (!target) return;
    const nextDone = !target.completed;
    const nowIso = new Date().toISOString();

    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: nextDone, updatedAt: nowIso } : t))
    );

    const key = `task:${id}`;
    if (nextDone) {
      const xp = target.priority === 'high' ? 25 : 15;
      const gems = target.priority === 'high' ? 8 : 5;
      applyRewardDelta(key, xp, gems, 'Task Completed');
    } else {
      setRewards((prev) => revokeActionReward(prev, key));
    }
  };

  const handleDeleteTask = (id) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  // Calendar Event & Reminder handlers
  const handleSaveEvent = (payload) => {
    const nowIso = new Date().toISOString();
    if (payload.id) {
      setEvents((prev) =>
        prev.map((evt) => (evt.id === payload.id ? { ...evt, ...payload, updatedAt: nowIso } : evt))
      );
    } else {
      setEvents((prev) => [
        ...prev,
        {
          id: createId(payload.entryType === 'reminder' ? 'rem' : 'evt'),
          entryType: payload.entryType || 'event',
          title: payload.title,
          date: payload.date,
          startTime: payload.startTime || '',
          endTime: payload.endTime || '',
          reminderTime: payload.reminderTime || '09:00',
          category: payload.category || 'personal',
          repeatYearly: Boolean(payload.repeatYearly),
          notes: payload.notes || '',
          updatedAt: nowIso,
        },
      ]);
    }
  };

  const handleDeleteEvent = (id) => {
    setEvents((prev) => prev.filter((e) => e.id !== id));
  };

  // College handlers
  const handleSaveCourse = (payload) => {
    const nowIso = new Date().toISOString();
    if (payload.id) {
      setCourses((prev) =>
        prev.map((c) => (c.id === payload.id ? { ...c, ...payload, updatedAt: nowIso } : c))
      );
    } else {
      setCourses((prev) => [
        ...prev,
        { ...payload, id: createId('crs'), updatedAt: nowIso },
      ]);
    }
  };

  const handleDeleteCourse = (id) => {
    setCourses((prev) => prev.filter((c) => c.id !== id));
  };

  const handleMarkAttendance = ({ date, courseId, slotId, status }) => {
    const key = makeAttendanceKey(date, courseId, slotId);
    setAttendance((prev) => {
      const existing = prev.find((r) => r.key === key);
      const nextRecord = {
        key,
        date,
        courseId,
        slotId,
        status,
        caughtUp: status === 'absent' ? Boolean(existing?.caughtUp) : true,
        note: existing?.note || '',
        updatedAt: new Date().toISOString(),
      };
      if (existing) {
        return prev.map((r) => (r.key === key ? nextRecord : r));
      }
      return [...prev, nextRecord];
    });

    const rewardKey = `att:${key}`;
    if (status === 'present') {
      applyRewardDelta(rewardKey, 15, 5, 'Attended Class');
    } else {
      setRewards((prev) => revokeActionReward(prev, rewardKey));
    }
  };

  const handleMarkAbsenceCaughtUp = (key) => {
    const nowIso = new Date().toISOString();
    setAttendance((prev) =>
      prev.map((r) => (r.key === key ? { ...r, caughtUp: true, updatedAt: nowIso } : r))
    );
    applyRewardDelta(`catchup:${key}`, 10, 4, 'Caught Up On Class');
  };

  const handleSaveAssessment = (payload) => {
    const nowIso = new Date().toISOString();
    setAssessments((prev) => [
      {
        id: createId('asmt'),
        ...payload,
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      ...prev,
    ]);
  };

  const handleToggleAssessmentStatus = (id) => {
    const item = assessments.find((a) => a.id === id);
    if (!item) return;
    const nextCompleted = item.status !== 'completed';
    const nowIso = new Date().toISOString();
    setAssessments((prev) =>
      prev.map((a) =>
        a.id === id
          ? { ...a, status: nextCompleted ? 'completed' : 'pending', updatedAt: nowIso }
          : a
      )
    );
    const meta = ASSESSMENT_KIND_META[item.kind] || ASSESSMENT_KIND_META.assignment;
    const rewardKey = `asmt:${id}`;
    if (nextCompleted) {
      applyRewardDelta(rewardKey, meta.xp, meta.gems, `${meta.label} Done`);
    } else {
      setRewards((prev) => revokeActionReward(prev, rewardKey));
    }
  };

  const handleDeleteAssessment = (id) => {
    setAssessments((prev) => prev.filter((a) => a.id !== id));
  };

  // Reward Shop handlers
  const handleBuyStreakFreeze = () => {
    if ((rewards.gems || 0) < STREAK_FREEZE_COST) return;
    setRewards((prev) => ({
      ...prev,
      gems: (prev.gems || 0) - STREAK_FREEZE_COST,
      streakFreezes: (prev.streakFreezes || 0) + 1,
    }));
    showRewardFeedback('Purchased Streak Freeze Shield!');
  };

  const handleSelectTheme = (theme) => {
    const unlocked = new Set(rewards.unlockedThemes || ['indigo']);
    if (unlocked.has(theme.id)) {
      setRewards((prev) => ({ ...prev, activeTheme: theme.id }));
      return;
    }
    if ((rewards.gems || 0) < theme.cost) return;
    setRewards((prev) => ({
      ...prev,
      gems: (prev.gems || 0) - theme.cost,
      unlockedThemes: [...(prev.unlockedThemes || ['indigo']), theme.id],
      activeTheme: theme.id,
    }));
    showRewardFeedback(`Unlocked ${theme.name} Theme!`);
  };

  const handleSelectTitle = (titleItem) => {
    const unlocked = new Set(rewards.unlockedTitles || ['Focused Builder']);
    if (unlocked.has(titleItem.id)) {
      setRewards((prev) => ({ ...prev, activeTitle: titleItem.id }));
      return;
    }
    if ((rewards.gems || 0) < titleItem.cost) return;
    setRewards((prev) => ({
      ...prev,
      gems: (prev.gems || 0) - titleItem.cost,
      unlockedTitles: [...(prev.unlockedTitles || ['Focused Builder']), titleItem.id],
      activeTitle: titleItem.id,
    }));
    showRewardFeedback(`Equipped Title: ${titleItem.id}`);
  };

  const handleRestoreSyncedState = (restored) => {
    setHabits(restored.habits);
    setTasks(restored.tasks);
    setEvents(restored.events);
    setCourses(restored.courses);
    setAttendance(restored.attendance);
    setAssessments(restored.assessments);
    setRewards(restored.rewards);
    setPrefs(restored.prefs);
  };

  const handleCompleteOnboarding = ({
    userName,
    focusMode,
    defaultTab,
    defaultAttendanceTarget,
    starterHabits,
    firstCourse,
  }) => {
    if (starterHabits?.length > 0) {
      const createdHabits = starterHabits.map((tpl) =>
        tpl.type === 'quit'
          ? {
              id: createId('hab'),
              title: tpl.title,
              type: 'quit',
              reminderTime: tpl.reminderTime || '20:00',
              createdAt: todayStr,
              streakStartDate: todayStr,
              lastRelapsedDate: null,
              relapsedDates: [],
              longestStreak: 1,
            }
          : {
              id: createId('hab'),
              title: tpl.title,
              type: 'build',
              reminderTime: tpl.reminderTime || '09:00',
              createdAt: todayStr,
              completedDates: [],
              frozenDates: [],
              longestStreak: 0,
            }
      );
      setHabits(createdHabits);
    }

    if (firstCourse) {
      setCourses([
        {
          ...firstCourse,
          id: createId('crs'),
          slots: (firstCourse.slots || []).map((s) => ({
            ...s,
            id: createId('slot'),
          })),
        },
      ]);
    }

    setPrefs((prev) => ({
      ...prev,
      userName,
      focusMode,
      activeTab: defaultTab || 'overview',
      defaultAttendanceTarget: defaultAttendanceTarget || 75,
      onboardingCompleted: true,
    }));
  };

  const handleLoadSampleData = (optionalName) => {
    const demo = buildDemoWorkspaceData(todayStr);
    const mergedPrefs = {
      ...demo.prefs,
      darkMode: prefs.darkMode,
      userName:
        typeof optionalName === 'string' ? optionalName : prefs.userName || '',
      onboardingCompleted: true,
    };
    handleRestoreSyncedState({ ...demo, prefs: mergedPrefs });
    showRewardFeedback('Sample data loaded! Clear anytime via Sync.');
  };

  const handleResetWorkspace = () => {
    const clean = resetWorkspaceStorage({
      prefs: {
        darkMode: prefs.darkMode,
        onboardingCompleted: false,
      },
    });
    handleRestoreSyncedState(clean);
  };

  const activeTab = prefs.activeTab || 'overview';
  const setActiveTab = (tab) => setPrefs((p) => ({ ...p, activeTab: tab }));

  const navBadges = {
    college: unresolvedAbsences.length + overallAttendance.atRiskCourses.length,
    habits: uncheckedAtProtection.length,
  };

  const stateSnapshot = {
    habits,
    tasks,
    events,
    courses,
    attendance,
    assessments,
    rewards,
    prefs,
  };

  if (!prefs.onboardingCompleted && !pendingSyncBanner) {
    return (
      <>
        <WelcomeOnboarding
          darkMode={prefs.darkMode}
          onToggleTheme={() =>
            setPrefs((p) => ({ ...p, darkMode: !p.darkMode }))
          }
          permission={permission}
          onEnableNotifications={requestPermission}
          onComplete={handleCompleteOnboarding}
          onLoadSampleData={handleLoadSampleData}
          onOpenSync={() => setSyncModalOpen(true)}
        />
        <SyncModal
          isOpen={syncModalOpen}
          incomingPair={incomingPair}
          stateSnapshot={stateSnapshot}
          onClose={() => {
            setSyncModalOpen(false);
            setIncomingPair(null);
          }}
          onRestoreState={handleRestoreSyncedState}
          onLoadSampleData={() => handleLoadSampleData()}
          onResetWorkspace={handleResetWorkspace}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 pb-20 text-zinc-900 transition-colors dark:bg-zinc-950 dark:text-zinc-100 sm:pb-10">
      <Header
        permission={permission}
        onEnableNotifications={requestPermission}
        darkMode={prefs.darkMode}
        onToggleTheme={() =>
          setPrefs((p) => ({ ...p, darkMode: !p.darkMode }))
        }
        canInstall={canInstall}
        isInstalled={isInstalled}
        onInstall={promptInstall}
        rewards={rewards}
        onOpenRewards={() => setActiveTab('habits')}
        onOpenSync={() => setSyncModalOpen(true)}
      />

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
        {/* Incoming #sync= URL confirmation banner */}
        {pendingSyncBanner && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-500/40 bg-indigo-500/15 p-4 text-xs">
            <div>
              <strong className="text-sm text-indigo-200">
                Sync Snapshot Detected in Link
              </strong>
              <p className="mt-0.5 text-indigo-200/80">
                Smart Merge combines new entries from both devices without overwriting existing ones.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const { state: mergedState, summary } = applyMergedSyncData(
                    stateSnapshot,
                    pendingSyncBanner
                  );
                  handleRestoreSyncedState(mergedState);
                  setPendingSyncBanner(null);
                  clearSyncHashFromUrl();
                  showRewardFeedback(formatMergeSummaryMessage(summary));
                }}
                className="rounded-lg bg-emerald-600 px-3.5 py-1.5 font-semibold text-white hover:bg-emerald-500"
              >
                Smart Merge (Keep Both)
              </button>
              <button
                type="button"
                onClick={() => {
                  const restored = applyDecodedSyncData(pendingSyncBanner);
                  handleRestoreSyncedState(restored);
                  setPendingSyncBanner(null);
                  clearSyncHashFromUrl();
                  showRewardFeedback('Replaced local data with shared snapshot.');
                }}
                className="rounded-lg border border-indigo-400/50 px-3 py-1.5 font-medium text-indigo-100"
              >
                Replace All
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingSyncBanner(null);
                  clearSyncHashFromUrl();
                }}
                className="rounded-lg border border-zinc-600 px-3 py-1.5 text-zinc-300"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <NavBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          badges={navBadges}
        />

        {updater.updateAvailable && (
          <UpdateBanner
            latestVersion={updater.latestVersion}
            onUpdateNow={updater.applyUpdate}
            onDismiss={updater.dismissBanner}
          />
        )}

        <StreakAlertBanner
          uncheckedHabits={uncheckedAtProtection}
          onQuickCheckIn={handleToggleBuildHabit}
        />

        {activeTab === 'overview' && (
          <div className="space-y-6">
            <TodaysFocus
              todayStr={todayStr}
              userName={prefs.userName}
              habits={habits}
              tasks={tasks}
              events={events}
              courses={courses}
              attendance={attendance}
              assessments={assessments}
              overallAttendance={overallAttendance}
              unresolvedAbsences={unresolvedAbsences}
              onToggleBuildHabit={handleToggleBuildHabit}
              onToggleTask={handleToggleTask}
              onMarkAttendance={handleMarkAttendance}
              onOpenTab={setActiveTab}
            />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-5">
                <TodoList
                  tasks={tasks}
                  todayStr={todayStr}
                  hideCompleted={prefs.hideCompleted}
                  onToggleHideCompleted={() =>
                    setPrefs((p) => ({ ...p, hideCompleted: !p.hideCompleted }))
                  }
                  onAddTask={handleAddTask}
                  onUpdateTask={handleUpdateTask}
                  onToggleTask={handleToggleTask}
                  onDeleteTask={handleDeleteTask}
                />
                <HabitTracker
                  habits={habits}
                  todayStr={todayStr}
                  streakFreezes={rewards.streakFreezes || 0}
                  onAddHabit={handleAddHabit}
                  onUpdateHabit={handleUpdateHabit}
                  onDeleteHabit={handleDeleteHabit}
                  onToggleBuild={handleToggleBuildHabit}
                  onRelapseQuit={handleRelapseQuitHabit}
                  onFreezeHabit={handleFreezeHabit}
                />
              </div>

              <div className="lg:col-span-7">
                <CalendarView
                  todayStr={todayStr}
                  events={events}
                  tasks={tasks}
                  habits={habits}
                  courses={courses}
                  assessments={assessments}
                  calendarView={prefs.calendarView}
                  showStreaks={prefs.showCalendarStreaks !== false}
                  onToggleShowStreaks={() =>
                    setPrefs((p) => ({
                      ...p,
                      showCalendarStreaks: !(p.showCalendarStreaks !== false),
                    }))
                  }
                  onChangeCalendarView={(view) =>
                    setPrefs((p) => ({ ...p, calendarView: view }))
                  }
                  onSaveEvent={handleSaveEvent}
                  onDeleteEvent={handleDeleteEvent}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'college' && (
          <div className="space-y-6">
            <CollegeHub
              todayStr={todayStr}
              courses={courses}
              attendance={attendance}
              assessments={assessments}
              onSaveCourse={handleSaveCourse}
              onDeleteCourse={handleDeleteCourse}
              onMarkAttendance={handleMarkAttendance}
              onMarkAbsenceCaughtUp={handleMarkAbsenceCaughtUp}
              onAddCatchUpTask={(title, dueDate) =>
                handleAddTask({ title, priority: 'high', dueDate })
              }
              onSaveAssessment={handleSaveAssessment}
              onToggleAssessmentStatus={handleToggleAssessmentStatus}
              onDeleteAssessment={handleDeleteAssessment}
            />

            <TodoList
              tasks={tasks}
              todayStr={todayStr}
              hideCompleted={prefs.hideCompleted}
              onToggleHideCompleted={() =>
                setPrefs((p) => ({ ...p, hideCompleted: !p.hideCompleted }))
              }
              onAddTask={handleAddTask}
              onUpdateTask={handleUpdateTask}
              onToggleTask={handleToggleTask}
              onDeleteTask={handleDeleteTask}
            />
          </div>
        )}

        {activeTab === 'habits' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <HabitTracker
                habits={habits}
                todayStr={todayStr}
                streakFreezes={rewards.streakFreezes || 0}
                onAddHabit={handleAddHabit}
                onUpdateHabit={handleUpdateHabit}
                onDeleteHabit={handleDeleteHabit}
                onToggleBuild={handleToggleBuildHabit}
                onRelapseQuit={handleRelapseQuitHabit}
                onFreezeHabit={handleFreezeHabit}
              />
            </div>
            <div className="lg:col-span-6">
              <RewardsHub
                rewards={rewards}
                onBuyStreakFreeze={handleBuyStreakFreeze}
                onSelectTheme={handleSelectTheme}
                onSelectTitle={handleSelectTitle}
              />
            </div>
          </div>
        )}

        {activeTab === 'calendar' && (
          <CalendarView
            todayStr={todayStr}
            events={events}
            tasks={tasks}
            habits={habits}
            courses={courses}
            assessments={assessments}
            calendarView={prefs.calendarView}
            showStreaks={prefs.showCalendarStreaks !== false}
            onToggleShowStreaks={() =>
              setPrefs((p) => ({
                ...p,
                showCalendarStreaks: !(p.showCalendarStreaks !== false),
              }))
            }
            onChangeCalendarView={(view) =>
              setPrefs((p) => ({ ...p, calendarView: view }))
            }
            onSaveEvent={handleSaveEvent}
            onDeleteEvent={handleDeleteEvent}
          />
        )}
      </main>

      <AppFooter
        appVersion={updater.appVersion}
        checking={updater.checking}
        statusMessage={updater.statusMessage}
        hasPendingUpdate={updater.hasPendingUpdate}
        onCheckUpdates={updater.checkForUpdates}
        onApplyUpdate={updater.applyUpdate}
      />

      <SyncModal
        isOpen={syncModalOpen}
        incomingPair={incomingPair}
        stateSnapshot={stateSnapshot}
        onClose={() => {
          setSyncModalOpen(false);
          setIncomingPair(null);
        }}
        onRestoreState={handleRestoreSyncedState}
        onLoadSampleData={() => handleLoadSampleData()}
        onResetWorkspace={handleResetWorkspace}
      />

      {/* XP / Rewards celebration toast */}
      {rewardToast && (
        <div
          role="status"
          className="fixed bottom-16 left-4 z-50 flex items-center gap-2 rounded-2xl border border-amber-500/40 bg-zinc-900/95 px-4 py-2.5 text-xs font-semibold text-amber-200 shadow-2xl sm:bottom-4"
        >
          <Sparkles className="h-4 w-4 text-amber-400" />
          <span>{rewardToast.message}</span>
        </div>
      )}

      {/* Scheduled reminder toast */}
      {lastAlertToast && (
        <div
          role="status"
          className="fixed bottom-16 right-4 z-50 flex max-w-sm items-start gap-3 rounded-2xl border border-indigo-500/40 bg-white dark:bg-zinc-900 p-4 shadow-2xl sm:bottom-4"
        >
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500">
            <BellRing className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {lastAlertToast.title}
            </p>
            <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
              {lastAlertToast.body}
            </p>
          </div>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss alert"
            className="rounded-lg p-1 text-zinc-400 hover:text-zinc-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
