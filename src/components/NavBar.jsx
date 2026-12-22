import { Calendar, Flame, GraduationCap, LayoutDashboard } from 'lucide-react';
import { WORKSPACE_TABS } from '../config/navigation.js';

const TAB_ICONS = {
  overview: LayoutDashboard,
  college: GraduationCap,
  habits: Flame,
  calendar: Calendar,
};

export function NavBar({
  activeTab,
  onSelectTab,
  badges = {},
}) {
  return (
    <>
      {/* Desktop / Tablet Top Segmented Navigation */}
      <nav
        aria-label="Workspace Navigation"
        className="hidden sm:flex items-center gap-1.5 rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/70 p-1.5 shadow-sm"
      >
        {WORKSPACE_TABS.map((tab) => {
          const Icon = TAB_ICONS[tab.id] || LayoutDashboard;
          const active = activeTab === tab.id;
          const badgeCount = badges[tab.id] || 0;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'accent-btn shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
              {badgeCount > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-rose-500/20 text-rose-500'
                  }`}
                >
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Mobile Bottom Navigation Bar for one-handed zero-friction access */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 px-2 py-1.5 backdrop-blur-md sm:hidden"
      >
        {WORKSPACE_TABS.map((tab) => {
          const Icon = TAB_ICONS[tab.id] || LayoutDashboard;
          const active = activeTab === tab.id;
          const badgeCount = badges[tab.id] || 0;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`relative flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition ${
                active
                  ? 'text-indigo-500 dark:text-indigo-300'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.shortLabel}</span>
              {badgeCount > 0 && (
                <span className="absolute right-3 top-1 h-2 w-2 rounded-full bg-rose-500" />
              )}
            </button>
          );
        })}
      </nav>
    </>
  );
}
