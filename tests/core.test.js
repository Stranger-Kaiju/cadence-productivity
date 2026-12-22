import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeCourseAttendanceStats,
  computeOverallAttendance,
  getClassesForDate,
  getUnresolvedAbsences,
} from '../src/utils/college.js';
import { addDays, diffDays, getLocalDateStr, subtractMinutesFromHHMM } from '../src/utils/date.js';
import {
  generateAssessmentIcs,
  generateEventIcs,
  generateHabitIcs,
} from '../src/utils/ics.js';
import {
  createInitialRewardsState,
  evaluateNewBadges,
  getLevelProgress,
  grantActionReward,
  revokeActionReward,
} from '../src/utils/rewards.js';
import {
  applyFreezeToHabit,
  applyQuitRelapse,
  computeBuildStreaks,
  computeCalendarStreakWatch,
  computeQuitStreaks,
  getUncheckedHabitsForProtection,
  toggleBuildCheckIn,
} from '../src/utils/streaks.js';
import {
  buildCleanWorkspaceState,
  buildDemoWorkspaceData,
} from '../src/utils/storage.js';
import { createSyncPayload, decodeSyncInput } from '../src/utils/sync.js';

test('date helpers compute day differences across month/year boundaries cleanly', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(diffDays('2026-12-12', '2026-12-17'), 5);
  assert.equal(subtractMinutesFromHHMM('00:10', 15), '23:55');
  assert.match(getLocalDateStr(new Date(2026, 11, 17)), /^2026-12-17$/);
});

test('Build habit streak preserves yesterday run, supports Streak Freeze, and recomputes longest', () => {
  const today = '2026-12-17';
  const habit = {
    id: 'h1',
    type: 'build',
    completedDates: ['2026-12-14', '2026-12-15', '2026-12-16'],
    frozenDates: [],
    longestStreak: 3,
  };

  const before = computeBuildStreaks(habit.completedDates, today, habit.frozenDates);
  assert.equal(before.completedToday, false);
  assert.equal(before.currentStreak, 3);
  assert.equal(before.longestStreak, 3);

  const toggledOn = toggleBuildCheckIn(habit, today);
  const after = computeBuildStreaks(toggledOn.completedDates, today, toggledOn.frozenDates);
  assert.equal(after.completedToday, true);
  assert.equal(after.currentStreak, 4);
  assert.equal(after.longestStreak, 4);

  const toggledOff = toggleBuildCheckIn(toggledOn, today);
  const reverted = computeBuildStreaks(toggledOff.completedDates, today, toggledOff.frozenDates);
  assert.equal(reverted.currentStreak, 3);

  // Streak Freeze bridges a missed yesterday without inflating completed count
  const missedYesterday = {
    id: 'h2',
    type: 'build',
    completedDates: ['2026-12-14', '2026-12-15'],
    frozenDates: [],
    longestStreak: 2,
  };
  const frozen = applyFreezeToHabit(missedYesterday, '2026-12-16', today);
  const frozenStats = computeBuildStreaks(frozen.completedDates, today, frozen.frozenDates);
  assert.equal(frozenStats.currentStreak, 2);
});

test('Quit habit auto-increments daily and resets to 0 on Relapsed while keeping longest streak', () => {
  const today = '2026-12-17';
  const quitHabit = {
    id: 'q1',
    type: 'quit',
    createdAt: '2026-12-13',
    streakStartDate: '2026-12-13',
    lastRelapsedDate: null,
    relapsedDates: [],
    longestStreak: 5,
  };

  const active = computeQuitStreaks(quitHabit, today);
  assert.equal(active.currentStreak, 5);
  assert.equal(active.longestStreak, 5);
  assert.equal(active.relapsedToday, false);

  const tomorrowStats = computeQuitStreaks(quitHabit, '2026-12-18');
  assert.equal(tomorrowStats.currentStreak, 6);
  assert.equal(tomorrowStats.longestStreak, 6);

  const relapsed = applyQuitRelapse(quitHabit, today);
  const afterRelapse = computeQuitStreaks(relapsed, today);
  assert.equal(afterRelapse.currentStreak, 0);
  assert.equal(afterRelapse.longestStreak, 5);
  assert.equal(afterRelapse.relapsedToday, true);

  const nextDayClean = computeQuitStreaks(relapsed, '2026-12-18');
  assert.equal(nextDayClean.currentStreak, 1);
  assert.equal(nextDayClean.longestStreak, 5);
});

test('8:00 PM Save Your Streak protection flags only unchecked Build habits at >= 20:00', () => {
  const today = '2026-12-17';
  const habits = [
    { id: 'b1', title: 'Read', type: 'build', completedDates: [] },
    { id: 'b2', title: 'Walk', type: 'build', completedDates: [today] },
    { id: 'q1', title: 'No Sugar', type: 'quit', streakStartDate: today },
  ];

  const at759pm = new Date(2026, 11, 17, 19, 59);
  assert.equal(getUncheckedHabitsForProtection(habits, today, at759pm).length, 0);

  const at800pm = new Date(2026, 11, 17, 20, 0);
  const pending = getUncheckedHabitsForProtection(habits, today, at800pm);
  assert.equal(pending.length, 1);
  assert.equal(pending[0].id, 'b1');
});

test('Calendar Streak Watch computes consistency percentage and daily statuses', () => {
  const today = '2026-12-17';
  const habits = [
    {
      id: 'b1',
      title: 'Focus',
      type: 'build',
      createdAt: '2026-12-15',
      completedDates: ['2026-12-15', '2026-12-16', '2026-12-17'],
    },
  ];
  const watch = computeCalendarStreakWatch(habits, today, 30);
  assert.equal(watch.currentOverallStreak, 3);
  assert.equal(watch.bestOverallStreak, 3);
  assert.equal(watch.perfectDays30, 3);
  assert.equal(watch.thirtyDayConsistencyPct, 10);
});

test('College attendance calculates recovery classes, safe skips, and unresolved absences', () => {
  const course = {
    id: 'c1',
    code: 'CS201',
    name: 'Algorithms',
    targetAttendance: 75,
    baselinePresent: 2,
    baselineAbsent: 0,
    slots: [{ id: 's1', dayOfWeek: 4, startTime: '10:00', endTime: '11:00', room: 'LH1' }],
  };

  // 2026-12-17 is Thursday (dayOfWeek === 4)
  assert.equal(getClassesForDate([course], '2026-12-17').length, 1);

  const attendance = [
    { key: '2026-12-17__c1__s1', date: '2026-12-17', courseId: 'c1', slotId: 's1', status: 'absent', caughtUp: false },
  ];

  // 2 present, 1 absent => 66.7%, needs 1 consecutive class to hit 75% (3/4)
  const stats = computeCourseAttendanceStats(course, attendance);
  assert.equal(stats.present, 2);
  assert.equal(stats.absent, 1);
  assert.equal(stats.isBelowTarget, true);
  assert.equal(stats.classesNeeded, 1);

  const overall = computeOverallAttendance([course], attendance);
  assert.equal(overall.atRiskCourses.length, 1);
  assert.equal(getUnresolvedAbsences(attendance, [course]).length, 1);
});

test('Duolingo reward system prevents duplicate XP farming and unlocks milestone badges', () => {
  let rewards = createInitialRewardsState();
  const res1 = grantActionReward(rewards, 'habit:h1:2026-12-17', 20, 5);
  rewards = res1.rewards;
  assert.equal(res1.deltaXp, 20);

  // Repeating same key grants 0
  const resDup = grantActionReward(rewards, 'habit:h1:2026-12-17', 20, 5);
  assert.equal(resDup.deltaXp, 0);

  // Unchecking revokes back to 0 XP on fresh state
  rewards = revokeActionReward(rewards, 'habit:h1:2026-12-17');
  assert.equal(rewards.xp, 0);
  assert.equal(rewards.gems, 0);
  assert.equal(rewards.streakFreezes, 0);
  assert.equal(rewards.unlockedBadges.length, 0);

  const lvl = getLevelProgress(250);
  assert.equal(lvl.level, 3);

  const badgeEval = evaluateNewBadges(rewards, {
    maxHabitStreak: 7,
    level: 3,
    presentCount: 4,
    overallAttendancePct: 80,
    completedAssessments: 2,
  });
  assert.ok(badgeEval.newlyUnlocked.some((b) => b.id === 'streak_7'));
  assert.ok(badgeEval.newlyUnlocked.some((b) => b.id === 'attendance_ace'));
});

test('ICS and Sync serializers handle events, habits, assessments, and backups cleanly', () => {
  const eventIcs = generateEventIcs({
    id: 'e1',
    title: 'Sprint Review, Team',
    date: '2026-12-17',
    startTime: '14:00',
    endTime: '15:00',
    reminderTime: '13:45',
  });
  assert.match(eventIcs, /BEGIN:VCALENDAR/);
  assert.match(eventIcs, /SUMMARY:Sprint Review\\, Team/);
  assert.match(eventIcs, /TRIGGER:-PT15M/);

  const habitIcs = generateHabitIcs(
    { id: 'h1', title: 'Meditate', type: 'build', reminderTime: '08:00' },
    '2026-12-17'
  );
  assert.match(habitIcs, /RRULE:FREQ=DAILY/);

  const asmtIcs = generateAssessmentIcs(
    { id: 'a1', title: 'Midterm', kind: 'exam', dueDate: '2026-12-20', dueTime: '09:30', reminderTime: '08:30' },
    'CS201'
  );
  assert.match(asmtIcs, /SUMMARY:\[CS201\] EXAM: Midterm/);

  const payload = createSyncPayload({ habits: [{ id: '1' }], tasks: [], events: [] });
  const decoded = decodeSyncInput(JSON.stringify(payload));
  assert.equal(decoded.habits.length, 1);
});

test('fresh workspace starts completely empty while opt-in sample data is populated', () => {
  const clean = buildCleanWorkspaceState();
  assert.equal(clean.habits.length, 0);
  assert.equal(clean.tasks.length, 0);
  assert.equal(clean.events.length, 0);
  assert.equal(clean.courses.length, 0);
  assert.equal(clean.attendance.length, 0);
  assert.equal(clean.assessments.length, 0);
  assert.equal(clean.rewards.xp, 0);
  assert.equal(clean.rewards.gems, 0);
  assert.equal(clean.rewards.unlockedBadges.length, 0);
  assert.equal(clean.prefs.onboardingCompleted, false);

  const demo = buildDemoWorkspaceData('2026-12-22');
  assert.ok(demo.habits.length > 0);
  assert.ok(demo.courses.length > 0);
  assert.equal(demo.prefs.onboardingCompleted, true);
});
