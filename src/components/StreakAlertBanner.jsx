import { AlertTriangle, CheckCircle2 } from 'lucide-react';

export function StreakAlertBanner({ uncheckedHabits, onQuickCheckIn }) {
  if (!uncheckedHabits || uncheckedHabits.length === 0) return null;

  return (
    <div
      role="alert"
      className="rounded-2xl border border-amber-500/40 bg-gradient-to-r from-amber-500/15 via-rose-500/10 to-amber-500/15 p-4 shadow-lg shadow-amber-950/10"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-500 dark:text-amber-300">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                Save Your Streak
              </h2>
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                After 8:00 PM
              </span>
            </div>
            <p className="mt-0.5 text-xs text-amber-800/90 dark:text-amber-200/80">
              {uncheckedHabits.length} habit{uncheckedHabits.length > 1 ? 's' : ''} still
              unchecked today. Complete them before midnight to protect your streak.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {uncheckedHabits.map((habit) => (
            <button
              key={habit.id}
              type="button"
              onClick={() => onQuickCheckIn(habit.id)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-white/80 dark:bg-zinc-900/90 px-3 py-1.5 text-xs font-medium text-amber-900 dark:text-amber-200 transition hover:bg-emerald-500/15 hover:border-emerald-500/50 hover:text-emerald-700 dark:hover:text-emerald-300"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Check in: {habit.title}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
