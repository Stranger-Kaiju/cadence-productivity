# Architecture & Under-the-Hood Manual

This guide explains how **Cadence** works internally so you can learn the full workflow and cleanly add, update, or remove features in the future.

---

## 1. High-Level Stack & Philosophy

| Layer | Technology | Why It Was Chosen |
| --- | --- | --- |
| Bundler | **Vite** (`vite.config.js`) | Near-instant dev reload and tiny tree-shaken production builds. |
| UI Library | **React 19** | Component-driven UI where state changes automatically update views. |
| Styling | **Tailwind CSS v4** (`src/index.css`) | Utility classes + CSS custom properties (`[data-accent="..."]`) for instant theme switching. |
| Storage | **`localStorage`** (`src/utils/storage.js`) | Zero backend, zero login, instant reads/writes, 100% private on device. |
| Offline / Install | **`vite-plugin-pwa`** + Workbox | Automatically precaches every built JS/CSS/HTML/PNG asset in `dist/sw.js`. |
| Icons | **`lucide-react`** | Clean SVG icons, tree-shaken so unused icons add 0 bytes. |

---

## 2. Folder Map (Feature-First Layout)

```text
productivity-pwa/
├── .github/workflows/deploy.yml  # Auto-deploys dist/ to GitHub Pages on push
├── docs/                         # Learning manuals & guides
├── public/                       # Static favicon + PWA PNG icons
├── src/
│   ├── config/navigation.js      # Central registry of workspace tabs
│   ├── components/               # Core shared UI & dashboard views
│   │   ├── Header.jsx            # Top bar (Level/Gems pill, Sync, Alerts, Install, Theme)
│   │   ├── NavBar.jsx            # Desktop tabs + Mobile bottom navigation
│   │   ├── TodaysFocus.jsx       # Daily overview summary card
│   │   ├── StreakAlertBanner.jsx # Urgent 8:00 PM unchecked-habit banner
│   │   ├── HabitTracker.jsx      # Build & Quit habit cards + Freeze
│   │   ├── TodoList.jsx          # Tasks with priorities & due dates
│   │   ├── CalendarView.jsx      # Month/Week grids + 12-week Streak Heatmap
│   │   └── EventModal.jsx        # Date-click custom event composer
│   ├── features/                 # Self-contained plug-in feature modules
│   │   ├── onboarding/WelcomeOnboarding.jsx # First-run 3-step setup & opt-in demo
│   │   ├── college/CollegeHub.jsx # Timetable, Attendance %, Absence Watch & Exams
│   │   ├── rewards/RewardsHub.jsx # Duolingo-style XP, Gems, Themes, Titles & Badges
│   │   └── sync/SyncModal.jsx    # PC <-> Phone code/file/link transfer
│   ├── hooks/
│   │   ├── useNotifications.js   # 15-second background scheduler + Web Notifications API
│   │   └── usePwaInstall.js      # Captures browser beforeinstallprompt event
│   ├── utils/                    # Pure functions (framework-free & unit-tested!)
│   │   ├── date.js               # Local-timezone YYYY-MM-DD & calendar grid math
│   │   ├── streaks.js            # Build/Quit streak math, Freeze & Heatmap helpers
│   │   ├── college.js            # Attendance % & recovery/safe-skip formulas
│   │   ├── rewards.js            # XP curve, anti-farming action keys & badge checks
│   │   ├── ics.js                # RFC 5545 .ics calendar file exporter
│   │   ├── storage.js            # localStorage persistence & first-run seeding
│   │   └── sync.js               # Base64 sync codes & JSON backup serialization
│   ├── App.jsx                   # Central state owner & event wiring
│   ├── main.jsx                  # Entry point + Service Worker registration
│   └── index.css                 # Tailwind import & dynamic CSS variables
└── tests/core.test.js            # Fast Node built-in unit tests (`npm test`)
```

---

## 3. How State & `localStorage` Persistence Work

1. **Initialization (`loadInitialAppState`)**:
   - First-time visitors start with a **completely clean workspace** (`habits`, `tasks`, `events`, `courses`, `attendance`, `assessments` all `[]`, `rewards` at `0 XP / 0 Gems / 0 Badges`) and `prefs.onboardingCompleted: false`, launching the welcoming 3-step `WelcomeOnboarding` screen.
   - Users can optionally choose starter habits, add their first college course, import a Sync Code, or click **Explore with Sample Data** (`buildDemoWorkspaceData`).
   - Returning users upgrading from earlier versions skip onboarding automatically so their existing data stays intact, and anyone can click **Sync → Start Fresh & Welcome** anytime to reset locally.
2. **Automatic Saving**:
   - `App.jsx` holds state slices (`habits`, `tasks`, `events`, `courses`, `attendance`, `assessments`, `rewards`, `prefs`).
   - Each slice has a dedicated `useEffect` calling `saveHabits(...)`, `saveCourses(...)`, etc., whenever it changes.
3. **Why Local Date Strings (`YYYY-MM-DD`) Matter**:
   - Never use `new Date().toISOString().slice(0, 10)` for user dates! In timezones ahead or behind UTC (like IST `+05:30`), `.toISOString()` can shift to yesterday or tomorrow near midnight.
   - `src/utils/date.js` always extracts local `getFullYear()`, `getMonth() + 1`, and `getDate()`, and uses `Date.UTC(y, m - 1, d)` strictly for integer calendar-day subtraction (`diffDays`) so Daylight Saving Time never breaks streaks.

---

## 4. How Key Engines Work Under the Hood

### A. Habit Streaks & Streak Freeze (`src/utils/streaks.js`)
- **Build Habits**: Store an array of `completedDates` (`['2026-12-15', '2026-12-16']`) and optional `frozenDates`. `computeBuildStreaks` walks backward day-by-day starting from `today` (or `yesterday` if today isn't done yet) while each day is either completed or bridged by a Streak Freeze.
- **Quit Habits**: Store `streakStartDate` and `lastRelapsedDate`. Current streak is `diffDays(streakStartDate, today) + 1`, incrementing automatically each midnight without user clicks. Clicking **Relapsed** snapshots `longestStreak` first, sets `lastRelapsedDate = today`, and advances `streakStartDate = tomorrow` so today reads `0 days` and tomorrow restarts at `1 day`.

### B. College Attendance & Absence Reminders (`src/utils/college.js`)
- **Attendance Percentage**: `present / (present + absent) * 100`. Cancelled classes are tracked but excluded from the denominator.
- **Recovery Math**: When below target percentage $T$ (e.g. $0.75$), attending $x$ consecutive classes satisfies $\frac{P + x}{(P + A) + x} \ge T$, giving:
  $$x = \left\lceil \frac{T \cdot (P + A) - P}{1 - T} \right\rceil$$
- **Absence Reminders**: Every `absent` record starts with `caughtUp: false`. `getUnresolvedAbsences` surfaces all unreviewed absences in Today's Focus, College Hub, and daily browser notifications until you click **Mark Caught Up**.

### C. Duolingo-Style Rewards & Anti-Farming (`src/utils/rewards.js`)
- Every XP-earning action uses a unique key inside `rewards.awardedKeys` (e.g., `habit:hab_1:2026-12-17` or `att:2026-12-17__crs_dsa__slot_cs1`).
- Granting checks if that key already exists; unchecking revokes the exact recorded `{ xp, gems }`. This prevents gaining infinite XP by toggling checkboxes repeatedly.
- Purchasing a theme adds its ID to `unlockedThemes` and sets `data-accent="<theme>"` on `<html>`, updating CSS variables (`--accent`, `--accent-soft`, etc.) globally.

### D. Background Reminder Engine (`src/hooks/useNotifications.js`)
- A single `setInterval(..., 15000)` loop runs while the app is open.
- It compares the current local `HH:MM` against habit reminders, calendar events, class start times (15 minutes prior), academic deadlines, unresolved absences, and the 8:00 PM (`hours >= 20`) streak cutoff.
- Fired keys are saved in `cadence_notified_v1` per day so notifications never spam on refresh.

### E. Offline PWA Caching (`vite.config.js` + `src/main.jsx`)
- During `npm run build`, `vite-plugin-pwa` scans `dist/` and generates `dist/sw.js` containing exact file hashes for `index.html`, JS bundles, CSS, and PNG icons.
- When you open the deployed site once, the browser installs `sw.js` in the background. Afterward, even with Wi-Fi/cellular turned off, `sw.js` serves the entire app straight from the device cache.

---

## 5. How to Add a New Feature in the Future (4-Step Recipe)

Suppose you want to add a **Pomodoro Study Timer** or **Semester GPA Calculator**:

1. **Create Pure Logic**: Add `src/utils/gpa.js` with pure functions and write tests in `tests/core.test.js`.
2. **Create Feature UI**: Add `src/features/gpa/GpaHub.jsx`.
3. **Register Tab**: Add one object to `WORKSPACE_TABS` in `src/config/navigation.js`.
4. **Wire in `App.jsx`**: Render `<GpaHub />` when `activeTab === 'gpa'`, and optionally call `applyRewardDelta(...)` to award XP when milestones are hit!

Run `npm test` and `npm run build` to verify before pushing to GitHub.
