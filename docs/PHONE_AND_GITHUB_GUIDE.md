# GitHub Publishing & Phone Connection Handbook

Follow this guide to publish **Cadence** to your own GitHub repository, host it live on HTTPS for free, install it on your phone's home screen, and sync data between your PC and phone.

---

## Part 1: Publish to GitHub (Auto-Deployed via GitHub Pages)

### Step 1: Create a GitHub Repository
1. Sign in at https://github.com and click **+ → New repository**.
2. Name it something clean like `cadence-productivity` (keep it **Public** if using free GitHub Pages).
3. Do **not** check "Initialize with README" (your folder already has one). Click **Create repository**.

### Step 2: Push Your Code From Windows
Open PowerShell or Command Prompt inside `c:\Users\thego\Desktop\agy-vido\productivity-pwa`:

```powershell
cd C:\Users\thego\Desktop\agy-vido\productivity-pwa
git init
git add .
git commit -m "feat: Cadence offline productivity and college PWA"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/cadence-productivity.git
git push -u origin main
```

*(Replace `YOUR_USERNAME` and `cadence-productivity` with your actual GitHub username and repo name.)*

### Step 3: Turn On GitHub Pages Deployment
Because `.github/workflows/deploy.yml` is already included in this repo:
1. Go to your repository on GitHub → **Settings** → **Pages**.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. Wait ~1 minute (watch progress under the **Actions** tab).
4. Once green, GitHub gives you a permanent HTTPS URL:
   `https://YOUR_USERNAME.github.io/cadence-productivity/`

Every time you edit features later and run `git push`, GitHub Actions automatically tests, builds, and updates your live app!

---

## Part 2: Install on Your Phone's Home Screen

PWAs install directly from the browser once hosted over `https://`:

### Android (Chrome)
1. Open your GitHub Pages URL (`https://YOUR_USERNAME.github.io/cadence-productivity/`) in **Chrome**.
2. Tap the **⋮** menu (top right) → **Add to home screen** → **Install**.
3. Cadence now appears in your app drawer/home screen and works completely offline.

### iPhone / iPad (Safari)
1. Open your GitHub Pages URL in **Safari** (note: iOS requires Safari to install home-screen PWAs).
2. Tap the **Share** icon (square with upward arrow) at the bottom.
3. Scroll down and tap **Add to Home Screen** → **Add**.

---

## Part 3: Connect & Sync Data Between PC and Phone

Because Cadence is **100% offline-first with no cloud server**, your PC browser and your phone browser store data separately on each device. You can keep them in sync anytime in seconds using the built-in **Sync** button in the header:

### Method A: Sync Code or Sync Link (Fastest)
1. On your PC, click **Sync** in the top header.
2. Click **Copy Sync Code** (or **Share Sync Link**).
3. Send that text/link to yourself (WhatsApp "Message Yourself", Telegram Saved Messages, Discord, or email).
4. On your phone, open Cadence → tap **Sync** → paste the `CADENCE2:...` code → tap **Import & Replace Data** (or simply open the `#sync=...` link and tap **Import Data**).

### Method B: Backup JSON File
1. Click **Sync → Backup .json** to download `cadence-backup-YYYY-MM-DD.json`.
2. Transfer or store the file in Google Drive / iCloud / local folder.
3. On any other device, click **Sync → Upload .json File** to restore everything (habits, streaks, courses, attendance, exams, tasks, events, XP, Gems, and unlocked themes).

### Method C: Sync Reminders to Your Phone's Native Calendar
- Click **.ics** on any Habit, Event, or College Exam/Assignment to download an iCalendar file.
- Opening that `.ics` file on Android or iPhone adds it straight to **Google Calendar** or **Apple Calendar** with repeating alarms!
