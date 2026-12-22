import { addDays, getLocalDateStr } from './date.js';
import { createInitialRewardsState } from './rewards.js';

export const STORAGE_KEYS = {
  INITIALIZED: 'cadence_initialized_v1',
  COLLEGE_INITIALIZED: 'cadence_college_initialized_v2',
  HABITS: 'cadence_habits_v1',
  TASKS: 'cadence_tasks_v1',
  EVENTS: 'cadence_events_v1',
  PREFS: 'cadence_prefs_v1',
  NOTIFIED: 'cadence_notified_v1',
  COURSES: 'cadence_courses_v1',
  ATTENDANCE: 'cadence_attendance_v1',
  ASSESSMENTS: 'cadence_assessments_v1',
  REWARDS: 'cadence_rewards_v1',
};

export const DEFAULT_PREFS = {
  darkMode: true,
  hideCompleted: false,
  calendarView: 'month',
  showCalendarStreaks: true,
  activeTab: 'overview',
  onboardingCompleted: false,
  userName: '',
  focusMode: 'both', // 'both' | 'college' | 'habits'
  defaultAttendanceTarget: 75,
};

export function createId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

/**
 * Returns a completely clean, empty workspace state for first-time users.
 */
export function buildCleanWorkspaceState(overrides = {}) {
  return {
    habits: [],
    tasks: [],
    events: [],
    courses: [],
    attendance: [],
    assessments: [],
    rewards: createInitialRewardsState(),
    prefs: {
      ...DEFAULT_PREFS,
      ...(overrides.prefs || {}),
    },
  };
}

/**
 * Opt-in sample dataset loaded ONLY when a user clicks "Explore with Sample Data".
 */
export function buildDemoWorkspaceData(todayStr = getLocalDateStr()) {
  const habits = [
    {
      id: 'hab_deepwork',
      title: 'Deep Focus Session (45m)',
      type: 'build',
      reminderTime: '09:00',
      createdAt: addDays(todayStr, -4),
      completedDates: [
        addDays(todayStr, -3),
        addDays(todayStr, -2),
        addDays(todayStr, -1),
      ],
      frozenDates: [],
      longestStreak: 3,
    },
    {
      id: 'hab_read',
      title: 'Read 20 Pages',
      type: 'build',
      reminderTime: '20:30',
      createdAt: addDays(todayStr, -2),
      completedDates: [addDays(todayStr, -1)],
      frozenDates: [],
      longestStreak: 1,
    },
    {
      id: 'hab_doomscroll',
      title: 'No Late-Night Doomscrolling',
      type: 'quit',
      reminderTime: '21:30',
      createdAt: addDays(todayStr, -4),
      streakStartDate: addDays(todayStr, -4),
      lastRelapsedDate: null,
      relapsedDates: [],
      longestStreak: 5,
    },
  ];

  const tasks = [
    {
      id: 'task_1',
      title: 'Finish weekly priorities & inbox zero',
      priority: 'high',
      dueDate: todayStr,
      completed: false,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'task_2',
      title: 'Schedule study group room',
      priority: 'medium',
      dueDate: addDays(todayStr, 2),
      completed: false,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'task_3',
      title: 'Refill water bottle',
      priority: 'low',
      dueDate: '',
      completed: true,
      createdAt: new Date().toISOString(),
    },
  ];

  const events = [
    {
      id: 'evt_1',
      title: 'Evening Wrap-up & Tomorrow Plan',
      date: todayStr,
      startTime: '18:00',
      endTime: '18:30',
      reminderTime: '17:45',
    },
  ];

  const todayDow = new Date().getDay();
  const nextDow1 = (todayDow + 1) % 7;
  const nextDow2 = (todayDow + 2) % 7;

  const courses = [
    {
      id: 'crs_dsa',
      code: 'CS201',
      name: 'Data Structures & Algorithms',
      color: 'indigo',
      targetAttendance: 75,
      instructor: 'Dr. Mehta',
      baselinePresent: 8,
      baselineAbsent: 1,
      slots: [
        { id: 'slot_cs1', dayOfWeek: todayDow, startTime: '10:00', endTime: '11:00', room: 'LH-204' },
        { id: 'slot_cs2', dayOfWeek: nextDow2, startTime: '10:00', endTime: '11:00', room: 'LH-204' },
      ],
    },
    {
      id: 'crs_math',
      code: 'MA204',
      name: 'Linear Algebra & Probability',
      color: 'emerald',
      targetAttendance: 75,
      instructor: 'Prof. Iyer',
      baselinePresent: 5,
      baselineAbsent: 2,
      slots: [
        { id: 'slot_ma1', dayOfWeek: todayDow, startTime: '13:30', endTime: '14:30', room: 'B-108' },
        { id: 'slot_ma2', dayOfWeek: nextDow1, startTime: '11:00', endTime: '12:00', room: 'B-108' },
      ],
    },
  ];

  const yesterdayStr = addDays(todayStr, -1);
  const attendance = [
    {
      key: `${yesterdayStr}__crs_math__slot_ma2`,
      date: yesterdayStr,
      courseId: 'crs_math',
      slotId: 'slot_ma2',
      status: 'absent',
      caughtUp: false,
      note: 'Sample: Missed Eigenvalues lecture',
      updatedAt: new Date().toISOString(),
    },
  ];

  const assessments = [
    {
      id: 'asmt_quiz1',
      title: 'Trees & Graph Traversal Quiz',
      kind: 'quiz',
      courseId: 'crs_dsa',
      dueDate: addDays(todayStr, 1),
      dueTime: '10:00',
      reminderTime: '08:30',
      status: 'pending',
      notes: 'Review BFS/DFS complexity',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'asmt_assign1',
      title: 'Matrix Decomposition Lab Assignment',
      kind: 'assignment',
      courseId: 'crs_math',
      dueDate: addDays(todayStr, 3),
      dueTime: '23:59',
      reminderTime: '18:00',
      status: 'in_progress',
      notes: 'Submit PDF + notebook',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'asmt_exam1',
      title: 'Mid-Semester Assessment',
      kind: 'exam',
      courseId: 'crs_dsa',
      dueDate: addDays(todayStr, 6),
      dueTime: '09:30',
      reminderTime: '08:00',
      status: 'pending',
      notes: 'Hall A · Bring student ID',
      createdAt: new Date().toISOString(),
    },
  ];

  const rewards = {
    xp: 40,
    gems: 25,
    streakFreezes: 1,
    activeTheme: 'indigo',
    unlockedThemes: ['indigo'],
    activeTitle: 'Focused Builder',
    unlockedTitles: ['Focused Builder'],
    awardedKeys: {},
    unlockedBadges: ['first_xp'],
  };

  return {
    habits,
    tasks,
    events,
    courses,
    attendance,
    assessments,
    rewards,
    prefs: {
      ...DEFAULT_PREFS,
      onboardingCompleted: true,
    },
  };
}

export function loadInitialAppState() {
  const isInitialized = localStorage.getItem(STORAGE_KEYS.INITIALIZED) === 'true';

  if (!isInitialized) {
    const clean = buildCleanWorkspaceState();
    writeJson(STORAGE_KEYS.HABITS, clean.habits);
    writeJson(STORAGE_KEYS.TASKS, clean.tasks);
    writeJson(STORAGE_KEYS.EVENTS, clean.events);
    writeJson(STORAGE_KEYS.COURSES, clean.courses);
    writeJson(STORAGE_KEYS.ATTENDANCE, clean.attendance);
    writeJson(STORAGE_KEYS.ASSESSMENTS, clean.assessments);
    writeJson(STORAGE_KEYS.REWARDS, clean.rewards);
    writeJson(STORAGE_KEYS.PREFS, clean.prefs);
    localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
    localStorage.setItem(STORAGE_KEYS.COLLEGE_INITIALIZED, 'true');
    return clean;
  }

  const storedPrefs = readJson(STORAGE_KEYS.PREFS, {});
  const isCollegeInitialized =
    localStorage.getItem(STORAGE_KEYS.COLLEGE_INITIALIZED) === 'true';
  if (!isCollegeInitialized) {
    writeJson(STORAGE_KEYS.COURSES, readJson(STORAGE_KEYS.COURSES, []));
    writeJson(STORAGE_KEYS.ATTENDANCE, readJson(STORAGE_KEYS.ATTENDANCE, []));
    writeJson(STORAGE_KEYS.ASSESSMENTS, readJson(STORAGE_KEYS.ASSESSMENTS, []));
    if (localStorage.getItem(STORAGE_KEYS.REWARDS) === null) {
      writeJson(STORAGE_KEYS.REWARDS, createInitialRewardsState());
    }
    localStorage.setItem(STORAGE_KEYS.COLLEGE_INITIALIZED, 'true');
  }

  // Existing users upgrading from an earlier version skip onboarding automatically
  // so their saved workspace stays uninterrupted.
  const onboardingCompleted =
    typeof storedPrefs.onboardingCompleted === 'boolean'
      ? storedPrefs.onboardingCompleted
      : true;

  return {
    habits: readJson(STORAGE_KEYS.HABITS, []),
    tasks: readJson(STORAGE_KEYS.TASKS, []),
    events: readJson(STORAGE_KEYS.EVENTS, []),
    courses: readJson(STORAGE_KEYS.COURSES, []),
    attendance: readJson(STORAGE_KEYS.ATTENDANCE, []),
    assessments: readJson(STORAGE_KEYS.ASSESSMENTS, []),
    rewards: {
      ...createInitialRewardsState(),
      ...readJson(STORAGE_KEYS.REWARDS, {}),
    },
    prefs: {
      ...DEFAULT_PREFS,
      ...storedPrefs,
      onboardingCompleted,
    },
  };
}

export function resetWorkspaceStorage(overrides = {}) {
  const clean = buildCleanWorkspaceState(overrides);
  writeJson(STORAGE_KEYS.HABITS, clean.habits);
  writeJson(STORAGE_KEYS.TASKS, clean.tasks);
  writeJson(STORAGE_KEYS.EVENTS, clean.events);
  writeJson(STORAGE_KEYS.COURSES, clean.courses);
  writeJson(STORAGE_KEYS.ATTENDANCE, clean.attendance);
  writeJson(STORAGE_KEYS.ASSESSMENTS, clean.assessments);
  writeJson(STORAGE_KEYS.REWARDS, clean.rewards);
  writeJson(STORAGE_KEYS.PREFS, clean.prefs);
  writeJson(STORAGE_KEYS.NOTIFIED, {});
  localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
  localStorage.setItem(STORAGE_KEYS.COLLEGE_INITIALIZED, 'true');
  return clean;
}

export function exportAllState(state) {
  return {
    habits: state.habits || [],
    tasks: state.tasks || [],
    events: state.events || [],
    courses: state.courses || [],
    attendance: state.attendance || [],
    assessments: state.assessments || [],
    rewards: state.rewards || createInitialRewardsState(),
    prefs: state.prefs || DEFAULT_PREFS,
  };
}

export function importAllState(data) {
  const habits = Array.isArray(data.habits) ? data.habits : [];
  const tasks = Array.isArray(data.tasks) ? data.tasks : [];
  const events = Array.isArray(data.events) ? data.events : [];
  const courses = Array.isArray(data.courses) ? data.courses : [];
  const attendance = Array.isArray(data.attendance) ? data.attendance : [];
  const assessments = Array.isArray(data.assessments) ? data.assessments : [];
  const rewards = { ...createInitialRewardsState(), ...(data.rewards || {}) };
  const prefs = {
    ...DEFAULT_PREFS,
    ...(data.prefs || {}),
    onboardingCompleted: true,
  };

  writeJson(STORAGE_KEYS.HABITS, habits);
  writeJson(STORAGE_KEYS.TASKS, tasks);
  writeJson(STORAGE_KEYS.EVENTS, events);
  writeJson(STORAGE_KEYS.COURSES, courses);
  writeJson(STORAGE_KEYS.ATTENDANCE, attendance);
  writeJson(STORAGE_KEYS.ASSESSMENTS, assessments);
  writeJson(STORAGE_KEYS.REWARDS, rewards);
  writeJson(STORAGE_KEYS.PREFS, prefs);
  localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
  localStorage.setItem(STORAGE_KEYS.COLLEGE_INITIALIZED, 'true');

  return { habits, tasks, events, courses, attendance, assessments, rewards, prefs };
}

export function saveHabits(habits) {
  writeJson(STORAGE_KEYS.HABITS, habits);
}

export function saveTasks(tasks) {
  writeJson(STORAGE_KEYS.TASKS, tasks);
}

export function saveEvents(events) {
  writeJson(STORAGE_KEYS.EVENTS, events);
}

export function saveCourses(courses) {
  writeJson(STORAGE_KEYS.COURSES, courses);
}

export function saveAttendance(attendance) {
  writeJson(STORAGE_KEYS.ATTENDANCE, attendance);
}

export function saveAssessments(assessments) {
  writeJson(STORAGE_KEYS.ASSESSMENTS, assessments);
}

export function saveRewards(rewards) {
  writeJson(STORAGE_KEYS.REWARDS, rewards);
}

export function savePrefs(prefs) {
  writeJson(STORAGE_KEYS.PREFS, prefs);
}

export function loadNotifiedMap() {
  return readJson(STORAGE_KEYS.NOTIFIED, {});
}

export function saveNotifiedMap(map) {
  writeJson(STORAGE_KEYS.NOTIFIED, map);
}
