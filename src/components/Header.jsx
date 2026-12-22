import { useEffect, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Download,
  Gem,
  Moon,
  Share2,
  Sparkles,
  Sun,
  WifiOff,
} from 'lucide-react';
import { getLevelProgress } from '../utils/rewards.js';

export function Header({
  permission,
  onEnableNotifications,
  darkMode,
  onToggleTheme,
  canInstall,
  isInstalled,
  onInstall,
  rewards,
  onOpenRewards,
  onOpenSync,
}) {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  const levelInfo = getLevelProgress(rewards?.xp || 0);

  const renderNotifButton = () => {
    if (permission === 'granted') {
      return (
        <button
          type="button"
          onClick={onEnableNotifications}
          title="Browser notifications are enabled"
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-600 dark:text-emerald-300 transition hover:bg-emerald-500/15"
        >
          <BellRing className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Notifications On</span>
        </button>
      );
    }

    if (permission === 'denied') {
      return (
        <button
          type="button"
          onClick={onEnableNotifications}
          title="Notifications are blocked in browser site settings"
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-300 transition"
        >
          <BellOff className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Notifications Blocked</span>
        </button>
      );
    }

    if (permission === 'unsupported') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 dark:border-zinc-800 px-3 py-2 text-xs text-zinc-500">
          <BellOff className="h-3.5 w-3.5" />
          <span className="hidden md:inline">No Alerts API</span>
        </span>
      );
    }

    return (
      <button
        type="button"
        onClick={onEnableNotifications}
        className="accent-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold shadow-sm transition active:scale-[0.98]"
      >
        <Bell className="h-3.5 w-3.5" />
        <span>Enable Notifications</span>
      </button>
    );
  };

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="accent-btn flex h-9 w-9 items-center justify-center rounded-xl shadow-sm">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                Cadence
              </h1>
              {!isOnline ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-300">
                  <WifiOff className="h-2.5 w-2.5" />
                  Offline Ready
                </span>
              ) : (
                <span className="hidden lg:inline-flex items-center rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-900 px-2 py-0.5 text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                  Local-First PWA
                </span>
              )}
              {isInstalled && (
                <span className="hidden xl:inline-flex items-center rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-medium text-indigo-400">
                  Installed
                </span>
              )}
            </div>
            <p className="hidden sm:block text-xs text-zinc-500 dark:text-zinc-400">
              {rewards?.activeTitle || 'Personal & College Productivity'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Dynamic XP / Gems pill */}
          <button
            type="button"
            onClick={onOpenRewards}
            title="View XP, Rewards & Theme Shop"
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold transition hover:border-amber-500/50"
          >
            <span className="accent-btn rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
              Lv.{levelInfo.level}
            </span>
            <span className="hidden sm:inline tabular-nums text-zinc-700 dark:text-zinc-200">
              {levelInfo.xp} XP
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums text-sky-500 dark:text-sky-400">
              <Gem className="h-3.5 w-3.5" />
              {rewards?.gems || 0}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSync}
            title="Phone Sync, Share & Backup"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900 px-2.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition hover:border-indigo-500/50"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Sync</span>
          </button>

          {canInstall && (
            <button
              type="button"
              onClick={onInstall}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition hover:bg-zinc-200 dark:hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Install App</span>
            </button>
          )}

          {renderNotifButton()}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 transition hover:bg-zinc-200 dark:hover:bg-zinc-800"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
