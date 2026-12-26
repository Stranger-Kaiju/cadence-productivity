import {
  AlertCircle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  GraduationCap,
  ListTodo,
  ShieldCheck,
} from 'lucide-react';
import {
  getCalendarItemsForDate,
  getReminderCategoryMeta,
  isReminderItem,
} from '../utils/calendar.js';
import {
  ASSESSMENT_KIND_META,
  getClassesForDate,
  makeAttendanceKey,
} from '../utils/college.js';
import { diffDays, formatLongDate, formatTime12h } from '../utils/date.js';
import { getHabitStats } from '../utils/streaks.js';

export function TodaysFocus({
  todayStr,
  userName = '',
  habits,
  tasks,
  events,
  courses = [],
  attendance = [],
  assessments = [],
  overallAttendance,
  unresolvedAbsences = [],
  onToggleBuildHabit,
  onToggleTask,
  onMarkAttendance,
  onOpenTab,
}) {
  const hour = new Date().getHours();
  const greetingPrefix =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const pendingHabits = habits.filter((h) => {
    const stats = getHabitStats(h, todayStr);
    return h.type === 'build' && stats.isPendingToday;
  });

  const activeQuitCount = habits.filter((h) => h.type === 'quit').length;

  const dueTodayTasks = tasks.filter(
    (t) => !t.completed && t.dueDate === todayStr
  );

  const upcomingAssessments = assessments
    .filter((a) => a.status !== 'completed' && diffDays(todayStr, a.dueDate) <= 7)
    .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));

  const todaysClasses = getClassesForDate(courses, todayStr);
  const attendanceMap = new Map(attendance.map((rec) => [rec.key, rec.status]));

  const todaysEvents = getCalendarItemsForDate(events, todayStr);

  return (
    <section
      aria-label="Today's Focus"
      className="rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/70 p-5 shadow-sm"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-500 dark:text-indigo-400">
            {userName ? `${greetingPrefix}, ${userName}` : "Today's Focus"}
          </span>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            {formatLongDate(todayStr)}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {overallAttendance && overallAttendance.totalHeld > 0 && (
            <button
              type="button"
              onClick={() => onOpenTab?.('college')}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium tabular-nums ${
                overallAttendance.overallPct >= 75
                  ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                  : 'border-rose-500/35 bg-rose-500/10 text-rose-500'
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5" />
              Attendance: {overallAttendance.overallPct}%
            </button>
          )}
          {unresolvedAbsences.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenTab?.('college')}
              className="inline-flex items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 font-medium text-rose-500"
            >
              <AlertCircle className="h-3.5 w-3.5" />
              {unresolvedAbsences.length} Missed Class
            </button>
          )}
          {activeQuitCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 font-medium text-emerald-600 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              {activeQuitCount} Quit Streak{activeQuitCount > 1 ? 's' : ''} Active
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-4">
        {/* Pending Habits */}
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              <Flame className="h-4 w-4 text-emerald-500" />
              <span>Pending Habits</span>
            </div>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-300">
              {pendingHabits.length}
            </span>
          </div>
          {pendingHabits.length === 0 ? (
            <div className="space-y-1.5">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {habits.length === 0
                  ? 'No habits tracked yet.'
                  : 'All daily build habits checked in for today.'}
              </p>
              {habits.length === 0 && onOpenTab && (
                <button
                  type="button"
                  onClick={() => onOpenTab('habits')}
                  className="text-xs font-medium text-indigo-500 hover:underline dark:text-indigo-400"
                >
                  + Add your first habit
                </button>
              )}
            </div>
          ) : (
            <ul className="space-y-1.5">
              {pendingHabits.slice(0, 4).map((habit) => (
                <li key={habit.id}>
                  <button
                    type="button"
                    onClick={() => onToggleBuildHabit(habit.id)}
                    className="group flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-zinc-700 dark:text-zinc-200 transition hover:bg-zinc-200/60 dark:hover:bg-zinc-800/70"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-zinc-400 group-hover:text-emerald-500" />
                      <span className="truncate">{habit.title}</span>
                    </span>
                    {habit.reminderTime && (
                      <span className="shrink-0 tabular-nums text-[11px] text-zinc-400">
                        {formatTime12h(habit.reminderTime)}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Today's College Classes */}
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              <GraduationCap className="h-4 w-4 text-sky-400" />
              <span>Today&apos;s Classes</span>
            </div>
            <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-xs font-semibold tabular-nums text-sky-600 dark:text-sky-300">
              {todaysClasses.length}
            </span>
          </div>
          {todaysClasses.length === 0 ? (
            <div className="space-y-1.5">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {courses.length === 0
                  ? 'No classes added to your timetable yet.'
                  : 'No classes scheduled today.'}
              </p>
              {courses.length === 0 && onOpenTab && (
                <button
                  type="button"
                  onClick={() => onOpenTab('college')}
                  className="text-xs font-medium text-indigo-500 hover:underline dark:text-indigo-400"
                >
                  + Set up college courses
                </button>
              )}
            </div>
          ) : (
            <ul className="space-y-2">
              {todaysClasses.slice(0, 3).map((cls) => {
                const key = makeAttendanceKey(todayStr, cls.courseId, cls.slotId);
                const status = attendanceMap.get(key);
                return (
                  <li
                    key={key}
                    className="flex items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                        {cls.courseCode}
                      </div>
                      <div className="text-[10px] tabular-nums text-zinc-400">
                        {formatTime12h(cls.startTime)}
                      </div>
                    </div>
                    {onMarkAttendance && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onMarkAttendance({
                              date: todayStr,
                              courseId: cls.courseId,
                              slotId: cls.slotId,
                              status: 'present',
                            })
                          }
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            status === 'present'
                              ? 'bg-emerald-500 text-white'
                              : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500 hover:text-emerald-400'
                          }`}
                        >
                          P
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onMarkAttendance({
                              date: todayStr,
                              courseId: cls.courseId,
                              slotId: cls.slotId,
                              status: 'absent',
                            })
                          }
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            status === 'absent'
                              ? 'bg-rose-500 text-white'
                              : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500 hover:text-rose-400'
                          }`}
                        >
                          A
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Due Tasks & Academic Deadlines */}
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              <ListTodo className="h-4 w-4 text-amber-500" />
              <span>Due Tasks &amp; Exams</span>
            </div>
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold tabular-nums text-amber-600 dark:text-amber-300">
              {dueTodayTasks.length + upcomingAssessments.length}
            </span>
          </div>
          {dueTodayTasks.length === 0 && upcomingAssessments.length === 0 ? (
            <div className="space-y-1.5">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                No tasks due today or upcoming exams.
              </p>
              {tasks.length === 0 && assessments.length === 0 && onOpenTab && (
                <button
                  type="button"
                  onClick={() => onOpenTab('college')}
                  className="text-xs font-medium text-indigo-500 hover:underline dark:text-indigo-400"
                >
                  + Add a task or deadline
                </button>
              )}
            </div>
          ) : (
            <ul className="space-y-1.5">
              {dueTodayTasks.slice(0, 2).map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    className="group flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-xs text-zinc-700 dark:text-zinc-200 transition hover:bg-zinc-200/60 dark:hover:bg-zinc-800/70"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          task.priority === 'high'
                            ? 'bg-rose-500'
                            : task.priority === 'medium'
                            ? 'bg-amber-400'
                            : 'bg-sky-400'
                        }`}
                      />
                      <span className="truncate">{task.title}</span>
                    </span>
                    <span className="shrink-0 text-[10px] uppercase text-zinc-400">
                      {task.priority}
                    </span>
                  </button>
                </li>
              ))}
              {upcomingAssessments.slice(0, 2).map((asmt) => {
                const daysLeft = diffDays(todayStr, asmt.dueDate);
                const meta =
                  ASSESSMENT_KIND_META[asmt.kind] || ASSESSMENT_KIND_META.assignment;
                return (
                  <li
                    key={asmt.id}
                    className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs"
                  >
                    <span className="flex items-center gap-1.5 truncate text-zinc-700 dark:text-zinc-200">
                      <BookOpen className="h-3 w-3 shrink-0 text-rose-400" />
                      <span className="truncate">{asmt.title}</span>
                    </span>
                    <span
                      className={`shrink-0 rounded border px-1 py-0.5 text-[9px] font-semibold uppercase ${meta.badge}`}
                    >
                      {daysLeft <= 0 ? 'Today' : `${daysLeft}d`}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Scheduled Events & Reminders */}
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              <Calendar className="h-4 w-4 text-indigo-500" />
              <span>Events &amp; Reminders</span>
            </div>
            <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-xs font-semibold tabular-nums text-indigo-600 dark:text-indigo-300">
              {todaysEvents.length}
            </span>
          </div>
          {todaysEvents.length === 0 ? (
            <div className="space-y-1.5">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                No events or reminders on today&apos;s calendar.
              </p>
              {events.length === 0 && onOpenTab && (
                <button
                  type="button"
                  onClick={() => onOpenTab('calendar')}
                  className="text-xs font-medium text-indigo-500 hover:underline dark:text-indigo-400"
                >
                  + Add an event or reminder
                </button>
              )}
            </div>
          ) : (
            <ul className="space-y-1.5">
              {todaysEvents.slice(0, 4).map((evt) => {
                const rem = isReminderItem(evt);
                const cat = rem ? getReminderCategoryMeta(evt.category) : null;
                return (
                  <li
                    key={`${evt.id}-${todayStr}`}
                    className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs text-zinc-700 dark:text-zinc-200"
                  >
                    <span className="flex items-center gap-1.5 truncate font-medium">
                      {rem && (
                        <span className={`h-2 w-2 shrink-0 rounded-full ${cat.dot}`} />
                      )}
                      <span className="truncate">{evt.title}</span>
                    </span>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 tabular-nums text-[11px] ${
                        rem ? 'text-pink-400' : 'text-indigo-400'
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      {rem
                        ? cat.label
                        : formatTime12h(evt.startTime)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
