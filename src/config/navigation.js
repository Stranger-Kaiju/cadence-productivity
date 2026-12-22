/**
 * Central navigation registry.
 * To add a new feature tab in the future, register it here and wire its panel in App.jsx.
 */
export const WORKSPACE_TABS = [
  {
    id: 'overview',
    label: 'Overview',
    shortLabel: 'Today',
    description: 'Focus, alerts, classes & quick check-ins',
  },
  {
    id: 'college',
    label: 'College & Tasks',
    shortLabel: 'College',
    description: 'Timetable, attendance, exams, quizzes & to-dos',
  },
  {
    id: 'habits',
    label: 'Habits & Rewards',
    shortLabel: 'Habits',
    description: 'Build/Quit streaks, XP level, gems & shop',
  },
  {
    id: 'calendar',
    label: 'Calendar & Streaks',
    shortLabel: 'Calendar',
    description: 'Month/Week schedule, .ics export & streak heatmap',
  },
];
