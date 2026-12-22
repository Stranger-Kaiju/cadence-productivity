import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BellRing,
  Check,
  Flame,
  GraduationCap,
  Lock,
  Moon,
  Share2,
  Sparkles,
  Sun,
} from 'lucide-react';

const STARTER_HABIT_TEMPLATES = [
  { key: 'read', title: 'Read 20 Pages', type: 'build', reminderTime: '20:30' },
  { key: 'focus', title: 'Deep Focus Session (45m)', type: 'build', reminderTime: '09:00' },
  { key: 'water', title: 'Drink 2L Water', type: 'build', reminderTime: '11:00' },
  { key: 'workout', title: 'Exercise / Walk (30m)', type: 'build', reminderTime: '17:30' },
  { key: 'doomscroll', title: 'No Late-Night Doomscrolling', type: 'quit', reminderTime: '21:30' },
  { key: 'sugar', title: 'No Sugary Drinks', type: 'quit', reminderTime: '15:00' },
];

const FOCUS_MODES = [
  {
    id: 'both',
    title: 'Personal + College',
    description: 'Habits, streaks, rewards, timetable, attendance & exams',
    icon: Sparkles,
    defaultTab: 'overview',
  },
  {
    id: 'college',
    title: 'College Focus',
    description: 'Jump straight into classes, attendance & deadlines',
    icon: GraduationCap,
    defaultTab: 'college',
  },
  {
    id: 'habits',
    title: 'Habits & Daily Focus',
    description: 'Build routines, protect streaks & earn XP/rewards',
    icon: Flame,
    defaultTab: 'habits',
  },
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function WelcomeOnboarding({
  darkMode,
  onToggleTheme,
  permission,
  onEnableNotifications,
  onComplete,
  onLoadSampleData,
  onOpenSync,
}) {
  const [step, setStep] = useState(1);
  const [userName, setUserName] = useState('');
  const [focusMode, setFocusMode] = useState('both');
  const [attendanceTarget, setAttendanceTarget] = useState('75');
  const [selectedTemplates, setSelectedTemplates] = useState([]);

  // Optional first custom course
  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [courseDay, setCourseDay] = useState(new Date().getDay());
  const [courseStart, setCourseStart] = useState('10:00');
  const [courseEnd, setCourseEnd] = useState('11:00');
  const [courseRoom, setCourseRoom] = useState('');

  const toggleTemplate = (key) => {
    setSelectedTemplates((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleFinish = () => {
    const selectedMode =
      FOCUS_MODES.find((m) => m.id === focusMode) || FOCUS_MODES[0];

    const starterHabits = STARTER_HABIT_TEMPLATES.filter((t) =>
      selectedTemplates.includes(t.key)
    ).map(({ title, type, reminderTime }) => ({ title, type, reminderTime }));

    const targetNum = Math.min(
      100,
      Math.max(1, Number.parseInt(attendanceTarget, 10) || 75)
    );

    const firstCourse =
      courseCode.trim() && courseName.trim()
        ? {
            code: courseCode.trim().toUpperCase(),
            name: courseName.trim(),
            color: 'indigo',
            targetAttendance: targetNum,
            instructor: '',
            baselinePresent: 0,
            baselineAbsent: 0,
            slots: [
              {
                dayOfWeek: Number(courseDay),
                startTime: courseStart || '10:00',
                endTime: courseEnd || '11:00',
                room: courseRoom.trim(),
              },
            ],
          }
        : null;

    onComplete({
      userName: userName.trim(),
      focusMode,
      defaultTab: selectedMode.defaultTab,
      defaultAttendanceTarget: targetNum,
      starterHabits,
      firstCourse,
    });
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 transition-colors dark:bg-zinc-950 dark:text-zinc-100">
      {/* Minimal Top Bar */}
      <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="accent-btn flex h-9 w-9 items-center justify-center rounded-xl shadow-sm">
            <Sparkles className="h-4 w-4" />
          </div>
          <span className="text-base font-semibold tracking-tight">Cadence</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenSync}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 transition hover:border-indigo-500/50"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Import Sync Code</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main Welcome Card */}
      <main className="mx-auto max-w-3xl px-4 pb-16 pt-2 sm:px-6">
        <div className="accent-ring overflow-hidden rounded-3xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/80 shadow-xl">
          {/* Step Progress Bar */}
          <div className="border-b border-zinc-200 dark:border-zinc-800 px-6 py-4 sm:px-8">
            <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              <span>Welcome Setup</span>
              <span className="tabular-nums">Step {step} of 3</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="accent-btn h-full rounded-full transition-all duration-300"
                style={{ width: `${(step / 3) * 100}%` }}
              />
            </div>
          </div>

          <div className="p-6 sm:p-8">
            {/* STEP 1: Welcome & Personalize */}
            {step === 1 && (
              <div className="space-y-6">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-300">
                    <Lock className="h-3 w-3" />
                    Private &amp; Offline-First — No account needed
                  </span>
                  <h1 className="mt-4 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
                    Welcome to your personal rhythm.
                  </h1>
                  <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                    Track habits, earn XP and rewards, stay ahead of college attendance and exams, and keep everything stored safely right on your device.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="onboard-name"
                      className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      What should we call you? <span className="text-zinc-400">(optional)</span>
                    </label>
                    <input
                      id="onboard-name"
                      type="text"
                      value={userName}
                      onChange={(e) => setUserName(e.target.value)}
                      placeholder="e.g., Alex"
                      className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  {focusMode !== 'habits' && (
                    <div>
                      <label
                        htmlFor="onboard-target"
                        className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                      >
                        Minimum Attendance Target (%)
                      </label>
                      <input
                        id="onboard-target"
                        type="number"
                        min="1"
                        max="100"
                        value={attendanceTarget}
                        onChange={(e) => setAttendanceTarget(e.target.value)}
                        className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm tabular-nums text-zinc-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <span className="mb-2 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Choose your starting focus
                  </span>
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    {FOCUS_MODES.map((mode) => {
                      const Icon = mode.icon;
                      const active = focusMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setFocusMode(mode.id)}
                          className={`rounded-2xl border p-3.5 text-left transition ${
                            active
                              ? 'accent-pill border'
                              : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 hover:border-zinc-400 dark:hover:border-zinc-700'
                          }`}
                        >
                          <Icon className="mb-2 h-4 w-4" />
                          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {mode.title}
                          </div>
                          <p className="mt-1 text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                            {mode.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    onClick={() => onLoadSampleData(userName.trim())}
                    className="rounded-xl border border-zinc-300 dark:border-zinc-700 px-4 py-2.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 transition hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Explore with Sample Data
                  </button>

                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="accent-btn inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold shadow-sm transition"
                  >
                    <span>Set Up My Space</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: Optional Quick Picks */}
            {step === 2 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                    Pick a fresh starting point
                  </h2>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    Select any habits you&apos;d like to track from day one — or skip and build everything inside the dashboard.
                  </p>
                </div>

                <div>
                  <span className="mb-2.5 block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Optional Starter Habits ({selectedTemplates.length} selected)
                  </span>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {STARTER_HABIT_TEMPLATES.map((tpl) => {
                      const picked = selectedTemplates.includes(tpl.key);
                      return (
                        <button
                          key={tpl.key}
                          type="button"
                          onClick={() => toggleTemplate(tpl.key)}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition ${
                            picked
                              ? 'border-emerald-500/50 bg-emerald-500/10 text-zinc-900 dark:text-zinc-50'
                              : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-700'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                                picked
                                  ? 'border-emerald-500 bg-emerald-500 text-white'
                                  : 'border-zinc-400 dark:border-zinc-600'
                              }`}
                            >
                              {picked && <Check className="h-3.5 w-3.5" />}
                            </span>
                            <span className="truncate text-xs font-medium">{tpl.title}</span>
                          </div>
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              tpl.type === 'quit'
                                ? 'bg-rose-500/15 text-rose-500 dark:text-rose-300'
                                : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                            }`}
                          >
                            {tpl.type}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {focusMode !== 'habits' && (
                  <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-4">
                    <span className="mb-2 block text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                      Add your first college class <span className="font-normal text-zinc-400">(optional)</span>
                    </span>
                    <div className="grid gap-2.5 sm:grid-cols-3">
                      <input
                        type="text"
                        value={courseCode}
                        onChange={(e) => setCourseCode(e.target.value)}
                        placeholder="Code (e.g. CS101)"
                        className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        value={courseName}
                        onChange={(e) => setCourseName(e.target.value)}
                        placeholder="Course name"
                        className="sm:col-span-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="mt-2.5 grid gap-2.5 sm:grid-cols-4">
                      <select
                        value={courseDay}
                        onChange={(e) => setCourseDay(Number(e.target.value))}
                        aria-label="Class weekday"
                        className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
                      >
                        {WEEKDAYS.map((day, idx) => (
                          <option key={day} value={idx}>
                            {day}
                          </option>
                        ))}
                      </select>
                      <input
                        type="time"
                        value={courseStart}
                        onChange={(e) => setCourseStart(e.target.value)}
                        aria-label="Class start time"
                        className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="time"
                        value={courseEnd}
                        onChange={(e) => setCourseEnd(e.target.value)}
                        aria-label="Class end time"
                        className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={courseRoom}
                        onChange={(e) => setCourseRoom(e.target.value)}
                        placeholder="Room"
                        className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Back</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="accent-btn inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
                  >
                    <span>Continue</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: Notifications & Launch */}
            {step === 3 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                    {userName.trim()
                      ? `You're all set, ${userName.trim()}!`
                      : "You're ready to start fresh!"}
                  </h2>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    Your workspace starts clean at <strong>Level 1 · 0 XP · 0 Gems</strong>. Earn your first XP and unlock badges as soon as you check in a habit, finish a task, or attend a class.
                  </p>
                </div>

                <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
                        {permission === 'granted' ? (
                          <BellRing className="h-5 w-5 text-emerald-500" />
                        ) : (
                          <Bell className="h-5 w-5" />
                        )}
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          Reminders &amp; 8:00 PM Streak Protection
                        </h3>
                        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                          Get alerted 15 minutes before classes, for exams/quizzes, on missed-class catch-ups, and if any habit is still unchecked at 8:00 PM.
                        </p>
                      </div>
                    </div>

                    {permission === 'granted' ? (
                      <span className="shrink-0 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
                        Enabled
                      </span>
                    ) : permission === 'unsupported' ? (
                      <span className="shrink-0 text-xs text-zinc-400">Not supported</span>
                    ) : (
                      <button
                        type="button"
                        onClick={onEnableNotifications}
                        className="shrink-0 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 transition hover:bg-amber-500 hover:text-zinc-950"
                      >
                        Enable Alerts
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid gap-2.5 text-xs sm:grid-cols-3">
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 p-3">
                    <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {selectedTemplates.length} Habit{selectedTemplates.length === 1 ? '' : 's'}
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-500">
                      {selectedTemplates.length > 0 ? 'Ready for check-in' : 'Add anytime from Habits'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 p-3">
                    <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {courseCode.trim() && courseName.trim() ? courseCode.trim().toUpperCase() : '0 Courses'}
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-500">
                      Target: {attendanceTarget || 75}% attendance
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 p-3">
                    <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                      Level 1 · 0 XP
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-500">
                      Clean slate ready to earn
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Back</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleFinish}
                    className="accent-btn inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold shadow-md transition"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>Start Using Cadence</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
