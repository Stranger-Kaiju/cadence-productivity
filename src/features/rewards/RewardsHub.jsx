import {
  Award,
  BookOpen,
  Check,
  Crown,
  Flame,
  Gem,
  GraduationCap,
  Palette,
  Snowflake,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  BADGE_DEFINITIONS,
  REWARD_THEMES,
  REWARD_TITLES,
  STREAK_FREEZE_COST,
  getLevelProgress,
} from '../../utils/rewards.js';

const BADGE_ICONS = {
  zap: Zap,
  flame: Flame,
  trophy: Trophy,
  award: Award,
  graduation: GraduationCap,
  book: BookOpen,
};

export function RewardsHub({
  rewards,
  onBuyStreakFreeze,
  onSelectTheme,
  onSelectTitle,
}) {
  const levelInfo = getLevelProgress(rewards.xp);
  const unlockedThemes = new Set(rewards.unlockedThemes || ['indigo']);
  const unlockedTitles = new Set(rewards.unlockedTitles || ['Focused Builder']);
  const unlockedBadges = new Set(rewards.unlockedBadges || []);

  return (
    <section
      aria-label="Rewards & Progression"
      className="space-y-5 rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/70 p-5 shadow-sm"
    >
      {/* Level & Gems Hero */}
      <div className="accent-ring rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-gradient-to-br from-zinc-900 via-zinc-950 to-zinc-900 p-4 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="accent-btn flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-extrabold shadow-md">
              {levelInfo.level}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Level {levelInfo.level} &middot; {levelInfo.rankName}
                </span>
                <span className="accent-pill rounded-full border px-2 py-0.5 text-[10px] font-semibold">
                  {rewards.activeTitle}
                </span>
              </div>
              <h3 className="text-base font-bold text-zinc-50 tabular-nums">
                {levelInfo.xp} Total XP
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-300 tabular-nums">
              <Gem className="h-4 w-4 text-sky-400" />
              <span>{rewards.gems} Gems</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-xl border border-cyan-500/30 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-200 tabular-nums">
              <Snowflake className="h-4 w-4 text-cyan-300" />
              <span>{rewards.streakFreezes || 0} Freeze</span>
            </div>
          </div>
        </div>

        <div className="mt-3.5">
          <div className="mb-1 flex justify-between text-[11px] text-zinc-400 tabular-nums">
            <span>Progress to Level {levelInfo.level + 1}</span>
            <span>
              {levelInfo.inLevelXp} / {levelInfo.span} XP ({levelInfo.progressPct}%)
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className="accent-btn h-full rounded-full transition-all duration-500"
              style={{ width: `${levelInfo.progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Power-Ups & Unlockable Themes */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Streak Freeze Shop Card */}
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
                <Snowflake className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Streak Freeze Shield
                </h4>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Protects a missed Build habit day so your streak stays alive
                </p>
              </div>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-xs text-zinc-500 tabular-nums">
              Owned: <strong className="text-zinc-200">{rewards.streakFreezes || 0}</strong>
            </span>
            <button
              type="button"
              onClick={onBuyStreakFreeze}
              disabled={(rewards.gems || 0) < STREAK_FREEZE_COST}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-600 dark:text-cyan-200 transition hover:bg-cyan-500 hover:text-zinc-950 disabled:opacity-45 disabled:pointer-events-none"
            >
              <Gem className="h-3.5 w-3.5" />
              <span>Buy ({STREAK_FREEZE_COST} Gems)</span>
            </button>
          </div>
        </div>

        {/* Profile Titles */}
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-4">
          <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <Crown className="h-4 w-4 text-amber-400" />
            <span>Unlockable Titles</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {REWARD_TITLES.map((item) => {
              const isUnlocked = unlockedTitles.has(item.id);
              const isActive = rewards.activeTitle === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTitle(item)}
                  disabled={!isUnlocked && (rewards.gems || 0) < item.cost}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    isActive
                      ? 'accent-btn border-transparent'
                      : isUnlocked
                      ? 'border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-zinc-500'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-400 hover:border-amber-500/40'
                  } disabled:opacity-45`}
                >
                  {isActive && <Check className="h-3 w-3" />}
                  <span>{item.id}</span>
                  {!isUnlocked && (
                    <span className="text-[10px] text-sky-400">({item.cost})</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Unlockable Dynamic Accent Themes */}
      <div>
        <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          <Palette className="h-3.5 w-3.5" />
          <span>Dashboard Themes (Unlock with Gems)</span>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {REWARD_THEMES.map((theme) => {
            const isUnlocked = unlockedThemes.has(theme.id);
            const isActive = rewards.activeTheme === theme.id;
            const canAfford = (rewards.gems || 0) >= theme.cost;

            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onSelectTheme(theme)}
                disabled={!isUnlocked && !canAfford}
                className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition ${
                  isActive
                    ? 'accent-pill border'
                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 hover:border-zinc-400 dark:hover:border-zinc-700'
                } disabled:opacity-50`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`h-7 w-7 shrink-0 rounded-lg bg-gradient-to-br ${theme.swatch}`}
                  />
                  <div>
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {theme.name}
                    </div>
                    <div className="text-[10px] text-zinc-500">{theme.description}</div>
                  </div>
                </div>
                <span className="shrink-0 text-[11px] font-semibold">
                  {isActive ? (
                    <span className="text-emerald-400">Active</span>
                  ) : isUnlocked ? (
                    <span className="text-zinc-400">Equip</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-sky-400">
                      <Gem className="h-3 w-3" />
                      {theme.cost}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Achievement Trophy Case */}
      <div>
        <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          <Sparkles className="h-3.5 w-3.5" />
          <span>
            Milestones ({unlockedBadges.size}/{BADGE_DEFINITIONS.length} Unlocked)
          </span>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {BADGE_DEFINITIONS.map((badge) => {
            const Icon = BADGE_ICONS[badge.icon] || Award;
            const earned = unlockedBadges.has(badge.id);
            return (
              <div
                key={badge.id}
                className={`flex items-start gap-2.5 rounded-xl border p-3 ${
                  earned
                    ? 'border-amber-500/35 bg-amber-500/10'
                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/40 opacity-55'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    earned
                      ? 'bg-amber-500/20 text-amber-400'
                      : 'bg-zinc-800 text-zinc-500'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    <span>{badge.title}</span>
                    {earned && (
                      <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold text-amber-400">
                        +{badge.bonusGems} Gems
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {badge.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
