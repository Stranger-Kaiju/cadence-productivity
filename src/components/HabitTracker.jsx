import { useState } from 'react';
import {
  Award,
  Bell,
  CalendarPlus,
  Check,
  Flame,
  Pencil,
  Plus,
  RotateCcw,
  ShieldAlert,
  Snowflake,
  Trash2,
  X,
} from 'lucide-react';
import { addDays, formatTime12h } from '../utils/date.js';
import { downloadIcsFile, generateHabitIcs, slugifyFilename } from '../utils/ics.js';
import { getHabitStats } from '../utils/streaks.js';

export function HabitTracker({
  habits,
  todayStr,
  streakFreezes = 0,
  onAddHabit,
  onUpdateHabit,
  onDeleteHabit,
  onToggleBuild,
  onRelapseQuit,
  onFreezeHabit,
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [title, setTitle] = useState('');
  const [type, setType] = useState('build');
  const [reminderTime, setReminderTime] = useState('09:00');
  const [initialDays, setInitialDays] = useState('1');
  const [filter, setFilter] = useState('all');

  const resetForm = () => {
    setTitle('');
    setType('build');
    setReminderTime('09:00');
    setInitialDays('1');
    setEditingId(null);
    setShowForm(false);
  };

  const handleOpenCreate = () => {
    if (showForm && !editingId) {
      resetForm();
      return;
    }
    setEditingId(null);
    setTitle('');
    setType('build');
    setReminderTime('09:00');
    setInitialDays('1');
    setShowForm(true);
  };

  const handleStartEdit = (habit) => {
    setEditingId(habit.id);
    setTitle(habit.title);
    setType(habit.type);
    setReminderTime(habit.reminderTime || '09:00');
    setShowForm(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;

    if (editingId) {
      onUpdateHabit(editingId, {
        title: trimmed,
        type,
        reminderTime,
      });
    } else {
      const cleanDays = Math.max(1, Number.parseInt(initialDays, 10) || 1);
      onAddHabit({
        title: trimmed,
        type,
        reminderTime,
        streakStartDate: addDays(todayStr, -(cleanDays - 1)),
        initialLongest: type === 'quit' ? cleanDays : 0,
      });
    }
    resetForm();
  };

  const handleExportHabitIcs = (habit) => {
    const ics = generateHabitIcs(habit, todayStr);
    downloadIcsFile(`habit-${slugifyFilename(habit.title)}.ics`, ics);
  };

  const filteredHabits = habits.filter((h) =>
    filter === 'all' ? true : h.type === filter
  );

  return (
    <section
      aria-label="Habit & Streak Tracker"
      className="rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/70 p-5 shadow-sm"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
            Habit &amp; Streak Tracker
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Earn +20 XP &amp; +5 Gems on every daily check-in
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-white dark:text-zinc-900 transition hover:opacity-90"
        >
          {showForm && !editingId ? (
            <>
              <X className="h-3.5 w-3.5" />
              <span>Close</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              <span>Add Habit</span>
            </>
          )}
        </button>
      </div>

      <div className="mb-4 flex items-center gap-1.5">
        {[
          { id: 'all', label: `All (${habits.length})` },
          { id: 'build', label: `Build (${habits.filter((h) => h.type === 'build').length})` },
          { id: 'quit', label: `Quit (${habits.filter((h) => h.type === 'quit').length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              filter === tab.id
                ? 'accent-btn'
                : 'bg-zinc-100 dark:bg-zinc-800/70 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mb-4 space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70 p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
              {editingId ? 'Edit Habit' : 'New Habit'}
            </span>
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-zinc-400 hover:text-zinc-200"
            >
              Cancel
            </button>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Habit Name
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                type === 'build'
                  ? 'e.g., Morning Workout, Meditate 10m'
                  : 'e.g., No Sugar, Quit Smoking'
              }
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Habit Type
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setType('build')}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                    type === 'build'
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                      : 'border-zinc-300 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  Build (Make)
                </button>
                <button
                  type="button"
                  onClick={() => setType('quit')}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                    type === 'quit'
                      ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-300'
                      : 'border-zinc-300 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  Quit (Break)
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Reminder Time
              </label>
              <input
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-sm text-zinc-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {!editingId && type === 'quit' && (
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Starting Clean Streak (Days)
              </label>
              <input
                type="number"
                min="1"
                max="3650"
                value={initialDays}
                onChange={(e) => setInitialDays(e.target.value)}
                className="w-32 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-sm text-zinc-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none"
              />
              <span className="ml-2 text-[11px] text-zinc-500">
                Auto-increments daily unless you mark Relapsed
              </span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="accent-btn rounded-lg px-4 py-2 text-xs font-semibold"
            >
              {editingId ? 'Save Changes' : 'Create Habit'}
            </button>
          </div>
        </form>
      )}

      {filteredHabits.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
          No habits in this view yet. Click &ldquo;Add Habit&rdquo; to start tracking.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredHabits.map((habit) => {
            const stats = getHabitStats(habit, todayStr);
            const isQuit = habit.type === 'quit';

            return (
              <div
                key={habit.id}
                data-testid={`habit-card-${habit.id}`}
                className="flex flex-col gap-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/60 p-3.5 transition hover:border-zinc-300 dark:hover:border-zinc-700 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                        isQuit
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                          : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                      }`}
                    >
                      {isQuit ? 'Quit' : 'Build'}
                    </span>
                    <h3 className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {habit.title}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1 font-medium text-zinc-700 dark:text-zinc-200 tabular-nums">
                      <Flame
                        className={`h-3.5 w-3.5 ${
                          stats.currentStreak > 0 ? 'text-amber-500' : 'text-zinc-500'
                        }`}
                      />
                      Current: {stats.currentStreak} {stats.currentStreak === 1 ? 'day' : 'days'}
                    </span>

                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Award className="h-3.5 w-3.5 text-indigo-400" />
                      Longest: {stats.longestStreak} {stats.longestStreak === 1 ? 'day' : 'days'}
                    </span>

                    <label className="inline-flex items-center gap-1">
                      <Bell className="h-3 w-3 text-zinc-400" />
                      <span className="sr-only">Reminder time for {habit.title}</span>
                      <input
                        type="time"
                        value={habit.reminderTime || '09:00'}
                        onChange={(e) =>
                          onUpdateHabit(habit.id, { reminderTime: e.target.value })
                        }
                        title={`Reminder at ${formatTime12h(habit.reminderTime || '09:00')}`}
                        className="rounded border border-transparent bg-transparent px-1 py-0.5 text-xs tabular-nums text-zinc-500 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700 focus:border-indigo-500 focus:outline-none"
                      />
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {!isQuit && stats.canUseFreeze && streakFreezes > 0 && onFreezeHabit && (
                    <button
                      type="button"
                      onClick={() => onFreezeHabit(habit.id, stats.yesterdayStr)}
                      title="Use 1 Streak Freeze to bridge yesterday's missed day"
                      className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-400 hover:bg-cyan-500 hover:text-zinc-950"
                    >
                      <Snowflake className="h-3.5 w-3.5" />
                      <span>Freeze</span>
                    </button>
                  )}

                  {isQuit ? (
                    <button
                      type="button"
                      onClick={() => onRelapseQuit(habit.id)}
                      disabled={stats.relapsedToday}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        stats.relapsedToday
                          ? 'border-rose-500/30 bg-rose-500/10 text-rose-500 dark:text-rose-300 opacity-75 cursor-default'
                          : 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300 hover:bg-rose-500 hover:text-white'
                      }`}
                    >
                      {stats.relapsedToday ? (
                        <>
                          <ShieldAlert className="h-3.5 w-3.5" />
                          <span>Relapsed Today</span>
                        </>
                      ) : (
                        <>
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Relapsed</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onToggleBuild(habit.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        stats.completedToday
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/25'
                          : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-500'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{stats.completedToday ? 'Done Today' : 'Check In'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleExportHabitIcs(habit)}
                    title="Export recurring reminder to Calendar (.ics)"
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 transition hover:border-indigo-500/50 hover:text-indigo-500"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    <span>.ics</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleStartEdit(habit)}
                    aria-label={`Edit ${habit.title}`}
                    title="Edit habit"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-200/70 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-200"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteHabit(habit.id)}
                    aria-label={`Delete ${habit.title}`}
                    title="Delete habit"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-rose-500/15 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
