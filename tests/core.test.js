import assert from 'node:assert/strict';
import test from 'node:test';
import {
  doesCalendarItemOccurOnDate,
  getCalendarItemsForDate,
} from '../src/utils/calendar.js';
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
import {
  buildPublishPacket,
  decodePublishPacket,
  parseMqttPackets,
} from '../src/utils/mqttWs.js';
import {
  MAX_PAIRED_DEVICES,
  decryptPayloadFromTransfer,
  deriveTopicForOtp,
  encryptPayloadForTransfer,
  formatOtpDisplay,
  generateOtpCode,
  normalizeOtp,
  parsePairHash,
  splitIntoChunks,
  summarizeSyncData,
} from '../src/utils/p2pSync.js';
import {
  buildDirectQrSyncUrl,
  createSyncPayload,
  decodeDirectQrSyncHash,
  decodeSyncInput,
  formatMergeSummaryMessage,
  mergeWorkspaceStates,
} from '../src/utils/sync.js';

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

test('ICS and Sync serializers handle events, habits, assessments, and backups cleanly', async () => {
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

  // Verify Direct QR gzip hash encode/decode round-trip
  globalThis.window = { location: { origin: 'https://example.com', pathname: '/app/' } };
  const directUrl = await buildDirectQrSyncUrl({ habits: [{ id: 'h1', title: 'Read' }], tasks: [], events: [] });
  delete globalThis.window;
  assert.ok(directUrl && directUrl.includes('#syncz='));
  const hashPart = directUrl.slice(directUrl.indexOf('#syncz='));
  const unpacked = await decodeDirectQrSyncHash(hashPart);
  assert.equal(unpacked.habits[0].title, 'Read');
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

test('Calendar Reminders support yearly recurrence, Feb 29 handling, and yearly ICS export', () => {
  const bday = {
    id: 'r1',
    entryType: 'reminder',
    category: 'birthday',
    title: "Mom's Birthday",
    date: '2026-05-14',
    reminderTime: '08:00',
    repeatYearly: true,
  };
  const leapBday = {
    id: 'r2',
    entryType: 'reminder',
    category: 'birthday',
    title: 'Leap Day',
    date: '2024-02-29',
    reminderTime: '09:00',
    repeatYearly: true,
  };
  const trip = {
    id: 'r3',
    entryType: 'reminder',
    category: 'travel',
    title: 'Flight to Delhi',
    date: '2026-12-30',
    reminderTime: '06:00',
    repeatYearly: false,
  };

  assert.equal(doesCalendarItemOccurOnDate(bday, '2027-05-14'), true);
  assert.equal(doesCalendarItemOccurOnDate(bday, '2027-05-15'), false);
  assert.equal(doesCalendarItemOccurOnDate(leapBday, '2026-02-28'), true);
  assert.equal(doesCalendarItemOccurOnDate(trip, '2026-12-30'), true);
  assert.equal(doesCalendarItemOccurOnDate(trip, '2027-12-30'), false);

  const items = getCalendarItemsForDate(
    [{ id: 'e1', entryType: 'event', title: 'Dinner', date: '2026-05-14', startTime: '19:00' }, bday],
    '2027-05-14'
  );
  assert.equal(items.length, 1);
  assert.equal(items[0].id, 'r1');

  const ics = generateEventIcs(bday);
  assert.match(ics, /RRULE:FREQ=YEARLY/);
  assert.match(ics, /SUMMARY:\[Birthday\] Mom's Birthday/);
});

test('2-device OTP and QR pairing helpers enforce 6-digit codes and parse hashes cleanly', () => {
  assert.equal(MAX_PAIRED_DEVICES, 2);
  const otp = generateOtpCode();
  assert.match(otp, /^\d{6}$/);
  assert.equal(normalizeOtp('482-913'), '482913');
  assert.equal(formatOtpDisplay('482913'), '482 913');

  const parsed = parsePairHash('#pair=482913&k=ab12cd34&b=1');
  assert.deepEqual(parsed, { otp: '482913', token: 'ab12cd34', brokerIndex: 1 });
  assert.deepEqual(parsePairHash('#pair=482913&k=ab12cd34'), {
    otp: '482913',
    token: 'ab12cd34',
    brokerIndex: null,
  });
  assert.equal(parsePairHash('#pair=12'), null);

  // Verify MQTT v3.1.1 PUBLISH framing & decoding round-trip
  const pktBytes = buildPublishPacket('cadence/sync/abc/ready', '{"type":"host_ready"}', {
    retain: true,
  });
  const { packets, remaining } = parseMqttPackets(pktBytes);
  assert.equal(packets.length, 1);
  assert.equal(remaining.length, 0);
  const decoded = decodePublishPacket(packets[0].headerByte, packets[0].body);
  assert.deepEqual(decoded, {
    topic: 'cadence/sync/abc/ready',
    payload: '{"type":"host_ready"}',
    retain: true,
  });

  const counts = summarizeSyncData({ habits: [1, 2], tasks: [1], events: [], courses: [1], assessments: [] });
  assert.equal(counts.habits, 2);
  assert.equal(counts.tasks, 1);
  assert.equal(counts.courses, 1);
});

test('E2EE sync derives deterministic topics, encrypts/decrypts via ECDH AES-GCM, and chunks cleanly', async () => {
  const topicA = await deriveTopicForOtp('482913');
  const topicB = await deriveTopicForOtp('482-913');
  assert.equal(topicA, topicB);
  assert.ok(!topicA.includes('482913'));

  const host = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
  const recv = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
  const hostKey = await crypto.subtle.deriveKey(
    { name: 'ECDH', public: recv.publicKey },
    host.privateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  const recvKey = await crypto.subtle.deriveKey(
    { name: 'ECDH', public: host.publicKey },
    recv.privateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  const sample = { app: 'cadence-pwa', data: { habits: Array.from({ length: 40 }, (_, i) => ({ id: `h${i}`, title: `Daily habit number ${i}` })) } };
  const encrypted = await encryptPayloadForTransfer(hostKey, sample);
  const chunks = splitIntoChunks(encrypted.cipherB64, 500);
  assert.ok(chunks.length >= 1);
  const decrypted = await decryptPayloadFromTransfer(recvKey, {
    ...encrypted,
    cipherB64: chunks.join(''),
  });
  assert.deepEqual(decrypted, sample);
});

test('Smart Two-Way Merge combines entries, streaks, classes, and rewards without double-counting', () => {
  const local = {
    habits: [
      {
        id: 'h_shared',
        title: 'Read 20 min',
        type: 'build',
        completedDates: ['2026-12-20', '2026-12-21'],
        frozenDates: ['2026-12-19'],
        longestStreak: 3,
        updatedAt: '2026-12-21T10:00:00.000Z',
      },
      {
        id: 'h_local_only',
        title: 'Stretch',
        type: 'build',
        completedDates: ['2026-12-22'],
        frozenDates: [],
        longestStreak: 1,
      },
      {
        id: 'q_shared',
        title: 'No Doomscrolling',
        type: 'quit',
        streakStartDate: '2026-12-15',
        lastRelapsedDate: null,
        relapsedDates: [],
        longestStreak: 6,
      },
    ],
    tasks: [
      { id: 't_local', title: 'Laptop task', priority: 'high', completed: false },
      { id: 't_tie', title: 'Submit lab', priority: 'medium', completed: false },
      { id: 't_edited', title: 'Old title', priority: 'low', completed: false, updatedAt: '2026-12-20T09:00:00.000Z' },
    ],
    events: [
      { id: 'e_local', entryType: 'event', title: 'Study Group', date: '2026-12-26' },
    ],
    courses: [
      {
        id: 'c_shared',
        code: 'CS201',
        name: 'Algorithms',
        slots: [{ id: 's1', dayOfWeek: 1, startTime: '09:00', endTime: '10:00' }],
      },
    ],
    attendance: [
      { key: '2026-12-20__c_shared__s1', status: 'absent', caughtUp: false, updatedAt: '2026-12-20T10:00:00.000Z' },
      { key: '2026-12-21__c_shared__s1', status: 'absent', caughtUp: false, updatedAt: '2026-12-21T10:00:00.000Z' },
    ],
    assessments: [
      { id: 'a_tie', title: 'Quiz 1', status: 'pending' },
    ],
    rewards: {
      xp: 35, // 20 shared + 15 local
      gems: 20, // 5 shared + 5 local + 10 badge bonus (base)
      streakFreezes: 1,
      activeTheme: 'indigo',
      unlockedThemes: ['indigo', 'emerald'],
      activeTitle: 'Focused Builder',
      unlockedTitles: ['Focused Builder'],
      awardedKeys: {
        'habit:h_shared:2026-12-21': { xp: 20, gems: 5 },
        'task:t_local': { xp: 15, gems: 5 },
      },
      unlockedBadges: ['first_xp'],
    },
    prefs: { userName: '', activeTab: 'overview', onboardingCompleted: false },
  };

  const incoming = {
    habits: [
      {
        id: 'h_shared',
        title: 'Read 20 min',
        type: 'build',
        completedDates: ['2026-12-21', '2026-12-22'],
        frozenDates: ['2026-12-18'],
        longestStreak: 5,
        updatedAt: '2026-12-22T08:00:00.000Z',
      },
      {
        id: 'h_phone_only',
        title: 'Hydrate',
        type: 'build',
        completedDates: ['2026-12-22'],
        frozenDates: [],
        longestStreak: 1,
      },
      {
        id: 'q_shared',
        title: 'No Doomscrolling',
        type: 'quit',
        streakStartDate: '2026-12-22',
        lastRelapsedDate: '2026-12-22',
        relapsedDates: ['2026-12-22'],
        longestStreak: 8,
      },
    ],
    tasks: [
      { id: 't_phone', title: 'Phone task', priority: 'medium', completed: false },
      { id: 't_tie', title: 'Submit lab', priority: 'medium', completed: true },
      { id: 't_edited', title: 'Updated title', priority: 'high', completed: true, updatedAt: '2026-12-22T12:00:00.000Z' },
    ],
    events: [
      { id: 'r_phone', entryType: 'reminder', category: 'birthday', title: "Alex's Birthday", date: '2026-12-28', repeatYearly: true },
    ],
    courses: [
      {
        id: 'c_shared',
        code: 'CS201',
        name: 'Algorithms',
        slots: [
          { id: 's1', dayOfWeek: 1, startTime: '09:00', endTime: '10:00' },
          { id: 's2', dayOfWeek: 3, startTime: '11:00', endTime: '12:00' },
        ],
      },
      { id: 'c_phone', code: 'MA204', name: 'Linear Algebra', slots: [] },
    ],
    attendance: [
      { key: '2026-12-20__c_shared__s1', status: 'absent', caughtUp: true, updatedAt: '2026-12-20T10:00:00.000Z' },
      { key: '2026-12-21__c_shared__s1', status: 'present', caughtUp: true, updatedAt: '2026-12-22T10:00:00.000Z' },
      { key: '2026-12-22__c_shared__s1', status: 'present', caughtUp: true, updatedAt: '2026-12-22T11:00:00.000Z' },
    ],
    assessments: [
      { id: 'a_tie', title: 'Quiz 1', status: 'completed' },
      { id: 'a_phone', title: 'Final Project', status: 'pending' },
    ],
    rewards: {
      xp: 45, // 20 shared + 25 phone
      gems: 28, // 5 shared + 8 phone + 15 badge bonus (base)
      streakFreezes: 2,
      activeTheme: 'amber',
      unlockedThemes: ['indigo', 'amber'],
      activeTitle: 'Streak Apprentice',
      unlockedTitles: ['Focused Builder', 'Streak Apprentice'],
      awardedKeys: {
        'habit:h_shared:2026-12-21': { xp: 20, gems: 5 },
        'task:t_phone': { xp: 25, gems: 8 },
      },
      unlockedBadges: ['first_xp', 'streak_3'],
    },
    prefs: { userName: 'Kaiju', activeTab: 'college', onboardingCompleted: true },
  };

  const { merged, summary } = mergeWorkspaceStates(local, incoming);

  // Habits: both unique habits kept, shared history unioned
  assert.equal(merged.habits.length, 4);
  const sharedBuild = merged.habits.find((h) => h.id === 'h_shared');
  assert.deepEqual(sharedBuild.completedDates, ['2026-12-20', '2026-12-21', '2026-12-22']);
  assert.deepEqual(sharedBuild.frozenDates, ['2026-12-18', '2026-12-19']);
  assert.equal(sharedBuild.longestStreak, 5);

  const sharedQuit = merged.habits.find((h) => h.id === 'q_shared');
  assert.equal(sharedQuit.lastRelapsedDate, '2026-12-22');
  assert.equal(sharedQuit.streakStartDate, '2026-12-22');
  assert.deepEqual(sharedQuit.relapsedDates, ['2026-12-22']);
  assert.equal(sharedQuit.longestStreak, 8);

  // Tasks: unique entries preserved, tie keeps completed, newer updatedAt wins
  assert.equal(merged.tasks.length, 4);
  assert.equal(merged.tasks.find((t) => t.id === 't_tie').completed, true);
  assert.equal(merged.tasks.find((t) => t.id === 't_edited').title, 'Updated title');

  // Events & Reminders
  assert.equal(merged.events.length, 2);

  // Courses union slots by slot.id
  assert.equal(merged.courses.length, 2);
  assert.equal(merged.courses.find((c) => c.id === 'c_shared').slots.length, 2);

  // Attendance: both-absent preserves caughtUp, newer updatedAt wins status change
  assert.equal(merged.attendance.length, 3);
  assert.equal(merged.attendance.find((r) => r.key === '2026-12-20__c_shared__s1').caughtUp, true);
  assert.equal(merged.attendance.find((r) => r.key === '2026-12-21__c_shared__s1').status, 'present');

  // Assessments: tie prefers completed
  assert.equal(merged.assessments.length, 2);
  assert.equal(merged.assessments.find((a) => a.id === 'a_tie').status, 'completed');

  // Rewards: shared awardedKey NOT double-counted (20 + 15 + 25 = 60 XP)
  assert.equal(merged.rewards.xp, 60);
  // Gems: max(10, 15) base + (5 + 5 + 8) awarded = 33
  assert.equal(merged.rewards.gems, 33);
  assert.equal(merged.rewards.streakFreezes, 2);
  assert.deepEqual(merged.rewards.unlockedThemes, ['amber', 'emerald', 'indigo']);
  assert.deepEqual(merged.rewards.unlockedBadges, ['first_xp', 'streak_3']);

  // Prefs: keeps local activeTab, fills missing userName, stays onboarded
  assert.equal(merged.prefs.activeTab, 'overview');
  assert.equal(merged.prefs.userName, 'Kaiju');
  assert.equal(merged.prefs.onboardingCompleted, true);

  // Summary counts & message
  assert.deepEqual(summary, {
    addedHabits: 1,
    addedTasks: 1,
    addedEvents: 1,
    addedCourses: 1,
    addedAttendance: 1,
    addedAssessments: 1,
    totalAdded: 6,
  });
  const msg = formatMergeSummaryMessage(summary);
  assert.match(msg, /Smart merged! Added 1 habit, 1 task, 1 event\/reminder, 1 course, 1 attendance log, 1 deadline/);
  assert.match(formatMergeSummaryMessage({ totalAdded: 0 }), /no brand-new items added/);
});
