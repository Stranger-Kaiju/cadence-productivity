import { useState } from 'react';
import { Check, Link2, RefreshCw, Share2 } from 'lucide-react';
import { getCanonicalAppUrl } from '../hooks/useAppUpdater.js';

export function AppFooter({
  appVersion,
  checking,
  statusMessage,
  hasPendingUpdate,
  onCheckUpdates,
  onApplyUpdate,
}) {
  const [copiedLink, setCopiedLink] = useState(false);

  const handleShareApp = async () => {
    const url = getCanonicalAppUrl();
    if (!url) return;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Cadence — Personal & College Productivity',
          text: 'Try Cadence — a free, offline-first habits, rewards, attendance & calendar app:',
          url,
        });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore share cancellation / clipboard errors
    }
  };

  return (
    <footer className="mx-auto mt-8 flex max-w-7xl flex-col items-center justify-between gap-3 border-t border-zinc-200/80 px-4 py-5 text-[11px] text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400 sm:flex-row sm:px-6">
      <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
        <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-300">
          Cadence v{appVersion}
        </span>
        <span>&middot;</span>
        <span>One permanent link · Offline-first PWA</span>
        {statusMessage && (
          <span className="rounded-md bg-zinc-200/70 px-2 py-0.5 text-[10px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
            {statusMessage}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {hasPendingUpdate ? (
          <button
            type="button"
            onClick={onApplyUpdate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Update Now</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onCheckUpdates}
            disabled={checking}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition hover:border-indigo-500/50 dark:border-zinc-700 dark:text-zinc-300 disabled:opacity-60"
          >
            <RefreshCw className={`h-3 w-3 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'Checking…' : 'Check for Updates'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleShareApp}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition hover:border-indigo-500/50 dark:border-zinc-700 dark:text-zinc-300"
        >
          {copiedLink ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span>App Link Copied</span>
            </>
          ) : typeof navigator !== 'undefined' && navigator.share ? (
            <>
              <Share2 className="h-3 w-3" />
              <span>Share App</span>
            </>
          ) : (
            <>
              <Link2 className="h-3 w-3" />
              <span>Copy App Link</span>
            </>
          )}
        </button>
      </div>
    </footer>
  );
}
