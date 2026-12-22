# Cadence — Offline-First Personal & College Productivity PWA

**Cadence** is a lightweight, zero-backend Progressive Web App built with **React**, **Vite**, and **Tailwind CSS**. Every habit, task, class schedule, attendance record, exam deadline, reward, and calendar event lives in your browser's `localStorage` and works 100% offline once installed.

---

## Key Features

- **Habit & Streak Tracker**: Create **Build** (make) and **Quit** (break) habits with Current/Longest streaks, inline reminder times, daily check-ins, Quit relapse resets, and **Streak Freeze** shields.
- **Duolingo-Style Progression & Rewards**: Earn **XP**, level up, collect **Focus Gems**, unlock **Milestone Badges**, buy **Streak Freezes**, and equip custom **Dashboard Accent Themes** & **Profile Titles**.
- **College Hub & Attendance Watch**:
  - Track weekly class schedules with one-tap **Present / Absent / Cancelled** roll call.
  - Live per-subject & overall attendance percentage with **safe-to-miss** and **classes-needed-to-recover** math.
  - **Missed Class Reminders** alert you whenever you were marked **Absent** until you mark yourself caught up.
  - Track **Exams, Assessments, Quizzes & Assignments** synced directly to the Calendar.
- **Calendar & Streak Watch**:
  - **Month** & **Week** views combining custom events, To-Do due dates, classes, and academic deadlines.
  - Built-in **12-Week Streak Heatmap** and daily **Streak Dots** so you can watch your consistency grow.
  - One-click **Export to Calendar (.ics)** for events, recurring habit reminders, and exams/assignments.
- **Notifications & 8:00 PM Streak Protection**: Background scheduler fires Web Notifications for habit reminders, upcoming classes (15m prior), exam/event alerts, unresolved absences, and an urgent **Save Your Streak** banner after 8:00 PM.
- **PC ↔ Phone Sync & Sharing**: Export/import `.json` backups, copy compact `CADENCE2:...` sync codes, or share `#sync=...` links without needing a server.

---

## Quick Start (Local Development)

> **Windows PowerShell note:** If PowerShell blocks `npm.ps1`, use `npm.cmd` (or standard `npm` in Command Prompt / Git Bash).

```bash
npm install
npm run dev
```

Build and preview the production Service Worker locally:

```bash
npm test
npm run build
npm run preview
```

---

## Documentation & Learning Manuals

- **[Architecture & How It Works Under the Hood](docs/ARCHITECTURE.md)** — Detailed walkthrough of the folder structure, `localStorage` data model, streak math, Service Worker offline caching, `.ics` generation, and how to add your own features cleanly.
- **[GitHub Publishing & Phone Sync Guide](docs/PHONE_AND_GITHUB_GUIDE.md)** — Step-by-step instructions to push this project to GitHub, auto-deploy via GitHub Pages, install on Android/iOS home screens, and sync data between PC and phone.

---

## License

[MIT](LICENSE)
