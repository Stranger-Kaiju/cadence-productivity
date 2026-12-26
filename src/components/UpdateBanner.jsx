import { RefreshCw, Sparkles, X } from 'lucide-react';

export function UpdateBanner({ latestVersion, onUpdateNow, onDismiss }) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs shadow-sm"
    >
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-500 dark:text-emerald-300">
          <Sparkles className="h-4 w-4" />
        </div>
        <div>
          <p className="font-semibold text-emerald-900 dark:text-emerald-100">
            New version available{latestVersion ? ` (v${latestVersion})` : ''}
          </p>
          <p className="text-[11px] text-emerald-800/80 dark:text-emerald-200/80">
            Update in one click — all your saved data stays safe on this device.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onUpdateNow}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Update Now</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss update banner"
          className="rounded-lg p-1 text-emerald-600/70 hover:bg-emerald-500/15 dark:text-emerald-300/70"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
