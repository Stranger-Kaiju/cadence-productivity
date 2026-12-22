export const REWARD_THEMES = [
  {
    id: 'indigo',
    name: 'Midnight Indigo',
    cost: 0,
    swatch: 'from-indigo-500 to-violet-600',
    description: 'Clean default workspace aura',
  },
  {
    id: 'emerald',
    name: 'Emerald Matrix',
    cost: 30,
    swatch: 'from-emerald-500 to-teal-600',
    description: 'Crisp forest momentum accent',
  },
  {
    id: 'amber',
    name: 'Solar Gold',
    cost: 50,
    swatch: 'from-amber-400 to-orange-500',
    description: 'Warm Duolingo-gold focus highlight',
  },
  {
    id: 'rose',
    name: 'Crimson Pulse',
    cost: 75,
    swatch: 'from-rose-500 to-pink-600',
    description: 'High-energy streak defense theme',
  },
  {
    id: 'cyan',
    name: 'Cyber Cyan',
    cost: 100,
    swatch: 'from-cyan-400 to-sky-500',
    description: 'Electric late-night study palette',
  },
];

export const REWARD_TITLES = [
  { id: 'Focused Builder', cost: 0 },
  { id: 'Streak Apprentice', cost: 20 },
  { id: 'Attendance Ace', cost: 40 },
  { id: 'Night Owl Scholar', cost: 60 },
  { id: 'Dean’s List Legend', cost: 90 },
];

export const STREAK_FREEZE_COST = 40;

export const LEVEL_TITLES = [
  'Rookie',
  'Initiator',
  'Consistent',
  'Dedicated',
  'Scholar',
  'Streak Guardian',
  'Flow Master',
  'Grandmaster',
  'Legend',
];

export const BADGE_DEFINITIONS = [
  {
    id: 'first_xp',
    title: 'First Spark',
    description: 'Earn your first XP in Cadence',
    icon: 'zap',
    bonusGems: 10,
    check: ({ rewards }) => rewards.xp >= 15,
  },
  {
    id: 'streak_3',
    title: '3-Day Flame',
    description: 'Reach a 3-day streak on any habit',
    icon: 'flame',
    bonusGems: 15,
    check: ({ maxHabitStreak }) => maxHabitStreak >= 3,
  },
  {
    id: 'streak_7',
    title: 'Week Warrior',
    description: 'Reach a 7-day streak on any habit',
    icon: 'trophy',
    bonusGems: 35,
    check: ({ maxHabitStreak }) => maxHabitStreak >= 7,
  },
  {
    id: 'level_3',
    title: 'Momentum Tier',
    description: 'Reach Level 3',
    icon: 'award',
    bonusGems: 25,
    check: ({ level }) => level >= 3,
  },
  {
    id: 'attendance_ace',
    title: 'Attendance Ace',
    description: 'Log at least 3 classes Present with 75%+ attendance',
    icon: 'graduation',
    bonusGems: 25,
    check: ({ presentCount, overallAttendancePct }) =>
      presentCount >= 3 && overallAttendancePct >= 75,
  },
  {
    id: 'scholar_submit',
    title: 'Deadline Crusher',
    description: 'Complete 2 exams, quizzes, assessments, or assignments',
    icon: 'book',
    bonusGems: 20,
    check: ({ completedAssessments }) => completedAssessments >= 2,
  },
];

export function getXpThresholdForLevel(level) {
  if (level <= 1) return 0;
  // Level 2: 100, Level 3: 250, Level 4: 450, Level 5: 700...
  return 50 * (level - 1) * (level + 2) / 2;
}

export function getLevelProgress(xp = 0) {
  const safeXp = Math.max(0, xp);
  let level = 1;
  while (safeXp >= getXpThresholdForLevel(level + 1)) {
    level += 1;
  }
  const levelStartXp = getXpThresholdForLevel(level);
  const nextLevelXp = getXpThresholdForLevel(level + 1);
  const span = Math.max(1, nextLevelXp - levelStartXp);
  const inLevelXp = safeXp - levelStartXp;
  const progressPct = Math.min(100, Math.round((inLevelXp / span) * 100));
  const rankName = LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)];

  return {
    level,
    rankName,
    xp: safeXp,
    inLevelXp,
    span,
    nextLevelXp,
    progressPct,
  };
}

export function createInitialRewardsState() {
  return {
    xp: 0,
    gems: 0,
    streakFreezes: 0,
    activeTheme: 'indigo',
    unlockedThemes: ['indigo'],
    activeTitle: 'Focused Builder',
    unlockedTitles: ['Focused Builder'],
    awardedKeys: {},
    unlockedBadges: [],
  };
}

/**
 * Grants XP/Gems once per unique action key so toggling states cannot infinitely farm points.
 */
export function grantActionReward(rewards, actionKey, xpAmount, gemAmount) {
  const awardedKeys = rewards.awardedKeys || {};
  if (awardedKeys[actionKey]) return { rewards, deltaXp: 0, deltaGems: 0 };

  return {
    rewards: {
      ...rewards,
      xp: Math.max(0, (rewards.xp || 0) + xpAmount),
      gems: Math.max(0, (rewards.gems || 0) + gemAmount),
      awardedKeys: {
        ...awardedKeys,
        [actionKey]: { xp: xpAmount, gems: gemAmount },
      },
    },
    deltaXp: xpAmount,
    deltaGems: gemAmount,
  };
}

/**
 * Revokes previously granted XP/Gems if the user unchecks an action.
 */
export function revokeActionReward(rewards, actionKey) {
  const awardedKeys = rewards.awardedKeys || {};
  const entry = awardedKeys[actionKey];
  if (!entry) return rewards;

  const nextKeys = { ...awardedKeys };
  delete nextKeys[actionKey];

  return {
    ...rewards,
    xp: Math.max(0, (rewards.xp || 0) - (entry.xp || 0)),
    gems: Math.max(0, (rewards.gems || 0) - (entry.gems || 0)),
    awardedKeys: nextKeys,
  };
}

/**
 * Evaluates newly earned achievement badges and grants their bonus Gems.
 */
export function evaluateNewBadges(rewards, context) {
  const currentUnlocked = new Set(rewards.unlockedBadges || []);
  const newlyUnlocked = [];
  let bonusGems = 0;

  for (const badge of BADGE_DEFINITIONS) {
    if (currentUnlocked.has(badge.id)) continue;
    if (badge.check({ ...context, rewards })) {
      currentUnlocked.add(badge.id);
      newlyUnlocked.push(badge);
      bonusGems += badge.bonusGems;
    }
  }

  if (newlyUnlocked.length === 0) {
    return { rewards, newlyUnlocked: [] };
  }

  return {
    rewards: {
      ...rewards,
      gems: (rewards.gems || 0) + bonusGems,
      unlockedBadges: Array.from(currentUnlocked),
    },
    newlyUnlocked,
  };
}
