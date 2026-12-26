import { useMemo, useState } from 'react';
import {
  Bell,
  BellPlus,
  Cake,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  GraduationCap,
  Pencil,
  Plane,
  Plus,
  Receipt,
  Repeat,
  Trash2,
} from 'lucide-react';
import {
  getCalendarItemsForDate,
  getReminderCategoryMeta,
  isReminderItem,
} from '../utils/calendar.js';
import { ASSESSMENT_KIND_META, getClassesForDate } from '../utils/college.js';
import {
  addDays,
  formatDisplayDate,
  formatLongDate,
  formatTime12h,
  getMonthGridDates,
  getWeekDates,
  parseLocalDate,
} from '../utils/date.js';
import {
  downloadIcsFile,
  generateAssessmentIcs,
  generateEventIcs,
  slugifyFilename,
} from '../utils/ics.js';
import {
  computeCalendarStreakWatch,
  getDayHabitSummary,
} from '../utils/streaks.js';
import { EventModal } from './EventModal.jsx';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const STREAK_DOT_CLASSES = {
  perfect: 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]',
  partial: 'bg-amber-400',
  relapse: 'bg-rose-500',
  none: 'bg-transparent',
};

const HEATMAP_CELL_CLASSES = {
  perfect: 'bg-emerald-500 hover:ring-2 hover:ring-emerald-300',
  partial: 'bg-amber-400/80 hover:ring-2 hover:ring-amber-300',
  relapse: 'bg-rose-500/85 hover:ring-2 hover:ring-rose-300',
  none: 'bg-zinc-200/80 dark:bg-zinc-800/80 hover:ring-2 hover:ring-zinc-500',
};

const REMINDER_ICONS = {
  birthday: Cake,
  travel: Plane,
  bill: Receipt,
  personal: BellPlus,
};

export function CalendarView({
  todayStr,
  events,
  tasks,
  habits = [],
  courses = [],
  assessments = [],
  calendarView,
  showStreaks = true,
  onToggleShowStreaks,
  onChangeCalendarView,
  onSaveEvent,
  onDeleteEvent,
}) {
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [cursorDate, setCursorDate] = useState(todayStr);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDate, setModalDate] = useState(todayStr);
  const [modalEntryType, setModalEntryType] = useState('event');
  const [editingEvent, setEditingEvent] = useState(null);

  const cursorParsed = parseLocalDate(cursorDate);
  const cursorYear = cursorParsed.getFullYear();
  const cursorMonth = cursorParsed.getMonth();

  const monthCells = useMemo(
    () => getMonthGridDates(cursorYear, cursorMonth),
    [cursorYear, cursorMonth]
  );

  const weekDays = useMemo(() => getWeekDates(cursorDate), [cursorDate]);

  const streakWatch = useMemo(
    () => computeCalendarStreakWatch(habits, todayStr, 84),
    [habits, todayStr]
  );

  const eventsByDate = useMemo(() => {
    const map = {};
    for (const evt of events) {
      if (!evt.date) continue;
      if (!map[evt.date]) map[evt.date] = [];
      map[evt.date].push(evt);
    }
    for (const list of Object.values(map)) {
      list.sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
    }
    return map;
  }, [events]);

  const tasksByDate = useMemo(() => {
    const map = {};
    for (const task of tasks) {
      if (!task.dueDate) continue;
      if (!map[task.dueDate]) map[task.dueDate] = [];
      map[task.dueDate].push(task);
    }
    return map;
  }, [tasks]);

  const assessmentsByDate = useMemo(() => {
    const map = {};
    for (const item of assessments) {
      if (!item.dueDate) continue;
      if (!map[item.dueDate]) map[item.dueDate] = [];
      map[item.dueDate].push(item);
    }
    return map;
  }, [assessments]);

  const courseMap = useMemo(
    () => new Map(courses.map((c) => [c.id, c])),
    [courses]
  );

  const handleNavigate = (dir) => {
    if (calendarView === 'week') {
      setCursorDate((prev) => addDays(prev, dir * 7));
      return;
    }
    const next = new Date(cursorYear, cursorMonth + dir, 1);
    const y = next.getFullYear();
    const m = String(next.getMonth() + 1).padStart(2, '0');
    setCursorDate(`${y}-${m}-01`);
  };

  const handleJumpToday = () => {
    setCursorDate(todayStr);
    setSelectedDate(todayStr);
  };

  const handleDateClick = (dateStr, entryType = 'event') => {
    setSelectedDate(dateStr);
    setModalDate(dateStr);
    setModalEntryType(entryType);
    setEditingEvent(null);
    setModalOpen(true);
  };

  const handleSelectDateOnly = (dateStr) => {
    setSelectedDate(dateStr);
    setCursorDate(dateStr);
  };

  const handleEditEvent = (evt) => {
    setSelectedDate(evt.date);
    setModalDate(evt.date);
    setModalEntryType(isReminderItem(evt) ? 'reminder' : 'event');
    setEditingEvent(evt);
    setModalOpen(true);
  };

  const handleExportEvent = (evt) => {
    const ics = generateEventIcs(evt);
    const prefix = isReminderItem(evt) ? 'reminder' : 'event';
    downloadIcsFile(`${prefix}-${slugifyFilename(evt.title)}.ics`, ics);
  };

  const headerLabel =
    calendarView === 'month'
      ? cursorParsed.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
      : `${weekDays[0].monthShort} ${weekDays[0].day} – ${weekDays[6].monthShort} ${weekDays[6].day}`;

  const selectedEvents = useMemo(
    () => getCalendarItemsForDate(events, selectedDate),
    [events, selectedDate]
  );
  const selectedTasks = tasksByDate[selectedDate] || [];
  const selectedAssessments = assessmentsByDate[selectedDate] || [];
  const selectedClasses = useMemo(
    () => getClassesForDate(courses, selectedDate),
    [courses, selectedDate]
  );
  const selectedHabitSummary = useMemo(
    () => getDayHabitSummary(habits, selectedDate),
    [habits, selectedDate]
  );

  return (
    <div className="space-y-6">
      {/* Calendar Streak Watch & Consistency Heatmap */}
      <section
        aria-label="Calendar Streak Watch"
        className="rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/70 p-5 shadow-sm"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                Calendar Streak Watch
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Watch your 12-week habit momentum — click any tile to inspect that day
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
            <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-semibold text-amber-600 dark:text-amber-300">
              Active Streak: {streakWatch.currentOverallStreak}d
            </span>
            <span className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-950 px-2.5 py-1 font-medium text-zinc-700 dark:text-zinc-300">
              Best: {streakWatch.bestOverallStreak}d
            </span>
            <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-600 dark:text-emerald-300">
              30d Consistency: {streakWatch.thirtyDayConsistencyPct}%
            </span>
          </div>
        </div>

        {/* 12-week (84-day) interactive streak grid */}
        <div className="overflow-x-auto pb-1">
          <div className="grid min-w-[540px] grid-flow-col grid-rows-7 gap-1.5">
            {streakWatch.days.map((day) => {
              const isSelected = day.dateStr === selectedDate;
              return (
                <button
                  key={day.dateStr}
                  type="button"
                  onClick={() => handleSelectDateOnly(day.dateStr)}
                  title={`${formatDisplayDate(day.dateStr)}: ${day.buildDone}/${day.buildTotal} build habits${
                    day.relapseCount > 0 ? ` (${day.relapseCount} relapse)` : ''
                  }`}
                  className={`h-3.5 w-3.5 rounded-[4px] transition ${
                    HEATMAP_CELL_CLASSES[day.status]
                  } ${isSelected ? 'ring-2 ring-white dark:ring-zinc-100' : ''}`}
                />
              );
            })}
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
              All habits done
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
              Partial
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
              Relapsed
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-zinc-700" />
              No logs
            </span>
          </div>
          <span>{streakWatch.perfectDays30} perfect days in last 30 days</span>
        </div>
      </section>

      {/* Main Calendar */}
      <section
        aria-label="Integrated Calendar & Events"
        className="rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/70 p-5 shadow-sm"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
              Calendar &amp; Events
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Events, reminders (birthdays, travel), to-dos, exams &amp; streak dots
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onToggleShowStreaks && (
              <button
                type="button"
                onClick={onToggleShowStreaks}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                  showStreaks
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                <span>Streak Dots</span>
              </button>
            )}

            <div className="inline-flex rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-950 p-0.5">
              {['month', 'week'].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeCalendarView(mode)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold capitalize transition ${
                    calendarView === mode
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-sm'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-1 py-0.5">
              <button
                type="button"
                onClick={() => handleNavigate(-1)}
                aria-label="Previous period"
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleJumpToday}
                className="rounded-lg px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => handleNavigate(1)}
                aria-label="Next period"
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleDateClick(selectedDate, 'reminder')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-pink-500/40 bg-pink-500/10 px-3 py-1.5 text-xs font-semibold text-pink-600 dark:text-pink-300 transition hover:bg-pink-600 hover:text-white"
            >
              <BellPlus className="h-3.5 w-3.5" />
              <span>Add Reminder</span>
            </button>

            <button
              type="button"
              onClick={() => handleDateClick(selectedDate, 'event')}
              className="accent-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Event</span>
            </button>
          </div>
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
            {headerLabel}
          </h3>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-indigo-500" />
              Event
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-pink-500" />
              Reminder
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Task Due
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              Exam / Quiz
            </span>
          </div>
        </div>

        {/* MONTH VIEW */}
        {calendarView === 'month' ? (
          <div className="overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
            <div className="grid grid-cols-7 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className="py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
              {monthCells.map((cell) => {
                const cellEvents = getCalendarItemsForDate(events, cell.dateStr);
                const cellTasks = tasksByDate[cell.dateStr] || [];
                const cellAsmts = assessmentsByDate[cell.dateStr] || [];
                const habitSummary = showStreaks
                  ? getDayHabitSummary(habits, cell.dateStr)
                  : null;
                const isToday = cell.dateStr === todayStr;
                const isSelected = cell.dateStr === selectedDate;

                const totalItems = cellEvents.length + cellTasks.length + cellAsmts.length;

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => handleDateClick(cell.dateStr)}
                    data-date={cell.dateStr}
                    className={`group flex min-h-[88px] flex-col items-stretch p-1.5 text-left transition sm:min-h-[100px] sm:p-2 ${
                      !cell.inCurrentMonth
                        ? 'bg-zinc-100/60 dark:bg-zinc-950/40 text-zinc-400 dark:text-zinc-600'
                        : 'bg-white dark:bg-zinc-900/40 hover:bg-indigo-50/40 dark:hover:bg-zinc-800/50'
                    } ${isSelected ? 'ring-2 ring-inset ring-indigo-500/70' : ''}`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1">
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                            isToday
                              ? 'accent-btn'
                              : cell.inCurrentMonth
                              ? 'text-zinc-700 dark:text-zinc-200'
                              : 'text-zinc-400 dark:text-zinc-600'
                          }`}
                        >
                          {cell.day}
                        </span>
                        {habitSummary && habitSummary.status !== 'none' && (
                          <span
                            title={`Streak status: ${habitSummary.buildDone}/${habitSummary.buildTotal} habits`}
                            className={`h-2 w-2 rounded-full ${
                              STREAK_DOT_CLASSES[habitSummary.status]
                            }`}
                          />
                        )}
                      </div>
                      <span className="opacity-0 text-[10px] font-medium text-indigo-400 group-hover:opacity-100">
                        + Add
                      </span>
                    </div>

                    <div className="space-y-1 overflow-hidden">
                      {cellEvents.slice(0, 2).map((evt) => {
                        if (isReminderItem(evt)) {
                          const cat = getReminderCategoryMeta(evt.category);
                          const RIcon = REMINDER_ICONS[cat.id] || BellPlus;
                          return (
                            <div
                              key={`${evt.id}-${cell.dateStr}`}
                              className={`flex items-center gap-1 truncate rounded px-1.5 py-0.5 text-[10px] font-medium ${cat.chip}`}
                            >
                              <RIcon className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">{evt.title}</span>
                            </div>
                          );
                        }
                        return (
                          <div
                            key={evt.id}
                            className="truncate rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:text-indigo-300"
                          >
                            {evt.startTime} {evt.title}
                          </div>
                        );
                      })}
                      {cellAsmts.slice(0, 2).map((asmt) => (
                        <div
                          key={asmt.id}
                          className={`truncate rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            asmt.status === 'completed'
                              ? 'bg-zinc-200/60 dark:bg-zinc-800/60 text-zinc-400 line-through'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          [{asmt.kind}] {asmt.title}
                        </div>
                      ))}
                      {cellTasks.slice(0, 2).map((task) => (
                        <div
                          key={task.id}
                          className={`truncate rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            task.completed
                              ? 'bg-zinc-200/70 dark:bg-zinc-800/70 text-zinc-400 line-through'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          • {task.title}
                        </div>
                      ))}
                      {totalItems > 4 && (
                        <div className="px-1 text-[10px] text-zinc-400">
                          +{totalItems - 4} more
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          /* WEEKLY VIEW */
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-7">
            {weekDays.map((wd) => {
              const dayEvents = getCalendarItemsForDate(events, wd.dateStr);
              const dayTasks = tasksByDate[wd.dateStr] || [];
              const dayAsmts = assessmentsByDate[wd.dateStr] || [];
              const dayClasses = getClassesForDate(courses, wd.dateStr);
              const habitSummary = showStreaks
                ? getDayHabitSummary(habits, wd.dateStr)
                : null;
              const isToday = wd.dateStr === todayStr;
              const isSelected = wd.dateStr === selectedDate;

              return (
                <div
                  key={wd.dateStr}
                  className={`flex min-h-[220px] flex-col rounded-xl border p-2.5 transition ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-500/5'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleDateClick(wd.dateStr)}
                    className="mb-2 flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800 pb-2 text-left"
                  >
                    <div>
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                        <span>{wd.weekdayShort}</span>
                        {habitSummary && habitSummary.status !== 'none' && (
                          <span
                            className={`h-2 w-2 rounded-full ${
                              STREAK_DOT_CLASSES[habitSummary.status]
                            }`}
                          />
                        )}
                      </div>
                      <div
                        className={`text-sm font-semibold tabular-nums ${
                          isToday
                            ? 'text-indigo-400'
                            : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {wd.monthShort} {wd.day}
                      </div>
                    </div>
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-indigo-600 hover:text-white">
                      <Plus className="h-3.5 w-3.5" />
                    </span>
                  </button>

                  <div className="flex-1 space-y-1.5">
                    {dayClasses.map((cls) => (
                      <div
                        key={cls.key}
                        className="rounded-lg border border-sky-500/25 bg-sky-500/10 px-2 py-1 text-[10px] text-sky-700 dark:text-sky-300"
                      >
                        <div className="font-semibold truncate">
                          {cls.courseCode} · {formatTime12h(cls.startTime)}
                        </div>
                      </div>
                    ))}

                    {dayEvents.map((evt) => {
                      const rem = isReminderItem(evt);
                      const cat = rem ? getReminderCategoryMeta(evt.category) : null;
                      const RIcon = rem ? REMINDER_ICONS[cat.id] || BellPlus : null;
                      return (
                        <div
                          key={`${evt.id}-${wd.dateStr}`}
                          className={`rounded-lg border p-2 text-[11px] ${
                            rem
                              ? cat.pill
                              : 'border-indigo-500/30 bg-indigo-500/10'
                          }`}
                        >
                          <div
                            className={`flex items-center gap-1 font-semibold truncate ${
                              rem ? '' : 'text-indigo-700 dark:text-indigo-200'
                            }`}
                          >
                            {RIcon && <RIcon className="h-3 w-3 shrink-0" />}
                            <span className="truncate">{evt.title}</span>
                          </div>
                          <div
                            className={`mt-0.5 text-[10px] tabular-nums ${
                              rem ? 'opacity-80' : 'text-indigo-500 dark:text-indigo-300'
                            }`}
                          >
                            {rem
                              ? `${cat.label} · ${formatTime12h(evt.reminderTime || '09:00')}`
                              : `${formatTime12h(evt.startTime)} – ${formatTime12h(evt.endTime)}`}
                          </div>
                          <div className="mt-1.5 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleExportEvent(evt)}
                              title="Export to Calendar (.ics)"
                              className="rounded bg-indigo-600/20 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 dark:text-indigo-200 hover:bg-indigo-600 hover:text-white"
                            >
                              .ics
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditEvent(evt)}
                              aria-label={`Edit ${evt.title}`}
                              className="ml-auto text-zinc-400 hover:text-zinc-200"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteEvent(evt.id)}
                              aria-label={`Delete ${evt.title}`}
                              className="text-zinc-400 hover:text-rose-500"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {dayAsmts.map((asmt) => (
                      <div
                        key={asmt.id}
                        className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[10px] font-medium text-rose-700 dark:text-rose-300 truncate"
                      >
                        [{asmt.kind}] {asmt.title}
                      </div>
                    ))}

                    {dayTasks.map((t) => (
                      <div
                        key={t.id}
                        className={`rounded-lg border px-2 py-1.5 text-[11px] ${
                          t.completed
                            ? 'border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 text-zinc-400 line-through'
                            : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        <div className="flex items-center gap-1 truncate">
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          <span className="truncate">{t.title}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Selected Day Agenda & Habit Snapshot */}
        <div className="mt-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Selected Date Snapshot
              </span>
              <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {formatLongDate(selectedDate)}
              </h4>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selectedHabitSummary.buildTotal > 0 && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-300">
                  <Flame className="h-3 w-3" />
                  {selectedHabitSummary.buildDone}/{selectedHabitSummary.buildTotal} habits
                </span>
              )}
              <button
                type="button"
                onClick={() => handleDateClick(selectedDate, 'reminder')}
                className="inline-flex items-center gap-1 rounded-lg border border-pink-500/35 bg-pink-500/10 px-2.5 py-1 text-xs font-medium text-pink-600 dark:text-pink-300 hover:bg-pink-600 hover:text-white"
              >
                <BellPlus className="h-3.5 w-3.5" />
                <span>New Reminder</span>
              </button>
              <button
                type="button"
                onClick={() => handleDateClick(selectedDate, 'event')}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-indigo-500/50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Event</span>
              </button>
            </div>
          </div>

          {selectedEvents.length === 0 &&
          selectedTasks.length === 0 &&
          selectedAssessments.length === 0 &&
          selectedClasses.length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              No classes, events, or deadlines on this date. Click any calendar date to schedule an event.
            </p>
          ) : (
            <div className="space-y-2">
              {selectedClasses.map((cls) => (
                <div
                  key={cls.key}
                  className="flex items-center justify-between rounded-xl border border-sky-500/25 bg-sky-500/10 px-3 py-2 text-xs"
                >
                  <span className="inline-flex items-center gap-2 font-medium text-sky-700 dark:text-sky-200">
                    <GraduationCap className="h-3.5 w-3.5" />
                    {cls.courseCode} — {cls.courseName}
                  </span>
                  <span className="tabular-nums text-[11px] text-sky-600 dark:text-sky-300">
                    {formatTime12h(cls.startTime)} – {formatTime12h(cls.endTime)}
                  </span>
                </div>
              ))}

              {selectedEvents.map((evt) => {
                const rem = isReminderItem(evt);
                const cat = rem ? getReminderCategoryMeta(evt.category) : null;
                const RIcon = rem ? REMINDER_ICONS[cat.id] || BellPlus : null;

                return (
                  <div
                    key={`${evt.id}-${selectedDate}`}
                    className="flex flex-col gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {rem && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${cat.pill}`}
                          >
                            <RIcon className="h-3 w-3" />
                            {cat.label}
                          </span>
                        )}
                        <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {evt.title}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {!rem && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-indigo-400" />
                            {formatTime12h(evt.startTime)} – {formatTime12h(evt.endTime)}
                          </span>
                        )}
                        {evt.reminderTime && (
                          <span className="inline-flex items-center gap-1">
                            <Bell className="h-3 w-3 text-amber-400" />
                            Alert {formatTime12h(evt.reminderTime)}
                          </span>
                        )}
                        {rem && evt.repeatYearly && (
                          <span className="inline-flex items-center gap-1 text-pink-500 dark:text-pink-300">
                            <Repeat className="h-3 w-3" />
                            Yearly
                          </span>
                        )}
                        {evt.notes && <span>&middot; {evt.notes}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleExportEvent(evt)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-300 transition hover:bg-indigo-600 hover:text-white"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                        <span>Export to Calendar (.ics)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditEvent(evt)}
                        aria-label={`Edit ${evt.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-200"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEvent(evt.id)}
                        aria-label={`Delete ${evt.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-rose-500/15 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {selectedAssessments.map((asmt) => {
                const course = courseMap.get(asmt.courseId);
                const meta =
                  ASSESSMENT_KIND_META[asmt.kind] || ASSESSMENT_KIND_META.assignment;
                return (
                  <div
                    key={asmt.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/25 bg-rose-500/5 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${meta.badge}`}
                      >
                        {meta.label}
                      </span>
                      <span
                        className={
                          asmt.status === 'completed'
                            ? 'line-through text-zinc-400'
                            : 'font-medium text-zinc-900 dark:text-zinc-100'
                        }
                      >
                        {asmt.title}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadIcsFile(
                          `${asmt.kind}-${slugifyFilename(asmt.title)}.ics`,
                          generateAssessmentIcs(asmt, course?.code)
                        )
                      }
                      className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-600 dark:text-zinc-300 hover:border-indigo-500"
                    >
                      Export .ics
                    </button>
                  </div>
                );
              })}

              {selectedTasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs"
                >
                  <span
                    className={
                      task.completed
                        ? 'line-through text-zinc-400'
                        : 'font-medium text-amber-700 dark:text-amber-300'
                    }
                  >
                    Task Due: {task.title}
                  </span>
                  <span className="rounded bg-zinc-200/70 dark:bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-600 dark:text-zinc-300">
                    {task.priority}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <EventModal
          isOpen={modalOpen}
          initialDate={modalDate}
          initialEntryType={modalEntryType}
          editingEvent={editingEvent}
          dayEvents={getCalendarItemsForDate(events, modalDate)}
          dayTasks={tasksByDate[modalDate] || []}
          onClose={() => {
            setModalOpen(false);
            setEditingEvent(null);
          }}
          onSave={onSaveEvent}
          onDeleteEvent={onDeleteEvent}
        />
      </section>
    </div>
  );
}
