import { addDays, diffDays } from './date.js';

/**
 * Computes current and longest streaks (in days) for a "build" habit.
 * Supports optional frozenDates (Streak Freeze) that preserve consecutive streaks
 * without inflating raw check-in counts.
 */
export function computeBuildStreaks(completedDates = [], todayStr, frozenDates = []) {
  const uniqueCompleted = Array.from(new Set(completedDates)).sort();
  const completedSet = new Set(uniqueCompleted);
  const frozenSet = new Set(frozenDates || []);
  const completedToday = completedSet.has(todayStr);
  const frozenToday = frozenSet.has(todayStr);

  const isBridged = (d) => completedSet.has(d) || frozenSet.has(d);

  let currentStreak = 0;
  let cursor = isBridged(todayStr) ? todayStr : addDays(todayStr, -1);
  while (isBridged(cursor)) {
    if (completedSet.has(cursor)) {
      currentStreak += 1;
    }
    cursor = addDays(cursor, -1);
  }

  // Compute longest streak across combined completed + frozen timeline
  const allDates = Array.from(new Set([...uniqueCompleted, ...frozenSet])).sort();
  let longestStreak = 0;
  let run = 0;
  let prev = null;
  for (const dateStr of allDates) {
    if (!prev || diffDays(prev, dateStr) !== 1) {
      run = completedSet.has(dateStr) ? 1 : 0;
    } else if (completedSet.has(dateStr)) {
      run += 1;
    }
    if (run > longestStreak) longestStreak = run;
    prev = dateStr;
  }

  return {
    currentStreak,
    longestStreak,
    completedToday,
    frozenToday,
  };
}

/**
 * Computes current and longest streaks for a "quit" habit.
 */
export function computeQuitStreaks(habit, todayStr) {
  const relapsedToday = habit.lastRelapsedDate === todayStr;
  const startDate = habit.streakStartDate || habit.createdAt || todayStr;
  const currentStreak = relapsedToday
    ? 0
    : Math.max(0, diffDays(startDate, todayStr) + 1);
  const longestStreak = Math.max(habit.longestStreak || 0, currentStreak);

  return {
    currentStreak,
    longestStreak,
    relapsedToday,
  };
}

export function getHabitStats(habit, todayStr) {
  if (habit.type === 'quit') {
    const stats = computeQuitStreaks(habit, todayStr);
    return {
      ...stats,
      completedToday: false,
      frozenToday: false,
      isPendingToday: false,
      canUseFreeze: false,
    };
  }
  const stats = computeBuildStreaks(
    habit.completedDates,
    todayStr,
    habit.frozenDates
  );
  const yesterdayStr = addDays(todayStr, -1);
  const twoDaysAgoStr = addDays(todayStr, -2);
  const completedSet = new Set(habit.completedDates || []);
  const frozenSet = new Set(habit.frozenDates || []);
  const missedYesterdayWithPriorRun =
    !completedSet.has(yesterdayStr) &&
    !frozenSet.has(yesterdayStr) &&
    completedSet.has(twoDaysAgoStr);

  return {
    ...stats,
    relapsedToday: false,
    isPendingToday: !stats.completedToday,
    canUseFreeze: missedYesterdayWithPriorRun,
    yesterdayStr,
  };
}

export function applyQuitRelapse(habit, todayStr) {
  const { currentStreak, longestStreak } = computeQuitStreaks(habit, todayStr);
  const prevRelapses = Array.isArray(habit.relapsedDates) ? habit.relapsedDates : [];
  const relapsedDates = prevRelapses.includes(todayStr)
    ? prevRelapses
    : [...prevRelapses, todayStr];

  return {
    ...habit,
    longestStreak: Math.max(longestStreak, currentStreak),
    lastRelapsedDate: todayStr,
    streakStartDate: addDays(todayStr, 1),
    relapsedDates,
  };
}

export function toggleBuildCheckIn(habit, todayStr) {
  const prev = Array.isArray(habit.completedDates) ? habit.completedDates : [];
  const hasToday = prev.includes(todayStr);
  const completedDates = hasToday
    ? prev.filter((d) => d !== todayStr)
    : [...prev, todayStr];
  const { longestStreak } = computeBuildStreaks(
    completedDates,
    todayStr,
    habit.frozenDates
  );

  return {
    ...habit,
    completedDates,
    longestStreak: Math.max(habit.longestStreak || 0, longestStreak),
  };
}

export function applyFreezeToHabit(habit, dateStr, todayStr) {
  const prevFrozen = Array.isArray(habit.frozenDates) ? habit.frozenDates : [];
  if (prevFrozen.includes(dateStr)) return habit;
  const frozenDates = [...prevFrozen, dateStr];
  const { longestStreak } = computeBuildStreaks(
    habit.completedDates,
    todayStr,
    frozenDates
  );
  return {
    ...habit,
    frozenDates,
    longestStreak: Math.max(habit.longestStreak || 0, longestStreak),
  };
}

export function isAfterStreakCutoff(now = new Date()) {
  return now.getHours() >= 20;
}

export function getUncheckedHabitsForProtection(habits, todayStr, now = new Date()) {
  if (!isAfterStreakCutoff(now)) return [];
  return habits.filter((h) => {
    if (h.type !== 'build') return false;
    const completed = Array.isArray(h.completedDates) && h.completedDates.includes(todayStr);
    return !completed;
  });
}

/**
 * Computes per-day habit status for Calendar Streak Overlay and Heatmap.
 */
export function getDayHabitSummary(habits, dateStr) {
  const buildHabits = habits.filter(
    (h) => h.type === 'build' && (!h.createdAt || h.createdAt <= dateStr)
  );
  const quitHabits = habits.filter(
    (h) => h.type === 'quit' && (!h.createdAt || h.createdAt <= dateStr)
  );

  const completedBuild = buildHabits.filter(
    (h) => Array.isArray(h.completedDates) && h.completedDates.includes(dateStr)
  );
  const frozenBuild = buildHabits.filter(
    (h) => Array.isArray(h.frozenDates) && h.frozenDates.includes(dateStr)
  );
  const relapsedQuit = quitHabits.filter(
    (h) => Array.isArray(h.relapsedDates) && h.relapsedDates.includes(dateStr)
  );

  const totalUnits = buildHabits.length + quitHabits.length;
  const cleanQuitCount = quitHabits.length - relapsedQuit.length;
  const positiveUnits = completedBuild.length + frozenBuild.length + cleanQuitCount;

  let status = 'none';
  if (relapsedQuit.length > 0) {
    status = 'relapse';
  } else if (buildHabits.length > 0) {
    if (completedBuild.length + frozenBuild.length === buildHabits.length) {
      status = 'perfect';
    } else if (completedBuild.length > 0) {
      status = 'partial';
    }
  } else if (quitHabits.length > 0) {
    status = 'perfect';
  }

  return {
    dateStr,
    buildTotal: buildHabits.length,
    buildDone: completedBuild.length,
    frozenCount: frozenBuild.length,
    quitTotal: quitHabits.length,
    relapseCount: relapsedQuit.length,
    completedTitles: completedBuild.map((h) => h.title),
    relapsedTitles: relapsedQuit.map((h) => h.title),
    completionRatio: totalUnits > 0 ? positiveUnits / totalUnits : 0,
    status,
  };
}

/**
 * Computes overall daily consistency metrics for the Calendar Streak Watch panel.
 */
export function computeCalendarStreakWatch(habits, todayStr, lookbackDays = 84) {
  const days = [];
  let perfectDays = 0;
  let activeDays = 0;

  for (let offset = -(lookbackDays - 1); offset <= 0; offset++) {
    const dateStr = addDays(todayStr, offset);
    const summary = getDayHabitSummary(habits, dateStr);
    days.push(summary);
    if (offset >= -29) {
      if (summary.status === 'perfect') perfectDays += 1;
      if (summary.status === 'perfect' || summary.status === 'partial') activeDays += 1;
    }
  }

  const isPositiveDay = (d) => d.status === 'perfect' || d.status === 'partial';
  let currentOverallStreak = 0;
  let idx = days.length - 1;
  if (!isPositiveDay(days[idx]) && idx > 0 && isPositiveDay(days[idx - 1])) {
    idx -= 1;
  }
  while (idx >= 0 && isPositiveDay(days[idx])) {
    currentOverallStreak += 1;
    idx -= 1;
  }

  let bestOverallStreak = 0;
  let run = 0;
  for (const d of days) {
    if (isPositiveDay(d)) {
      run += 1;
      if (run > bestOverallStreak) bestOverallStreak = run;
    } else {
      run = 0;
    }
  }

  const thirtyDayConsistencyPct = Math.round((activeDays / 30) * 100);

  return {
    days,
    currentOverallStreak,
    bestOverallStreak,
    perfectDays30: perfectDays,
    thirtyDayConsistencyPct,
  };
}
