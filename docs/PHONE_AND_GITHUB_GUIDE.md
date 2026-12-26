# GitHub Publishing, Permanent Link & Device Guide

Cadence uses **one single permanent link** for everyone — you never need `localhost` ports (`4173`, `4174`, etc.) or new links after pushing an update.

---

## One Permanent App Link

Once published on GitHub Pages, your app lives forever at:

`https://YOUR_USERNAME.github.io/YOUR_REPO/`

For this project:
`https://stranger-kaiju.github.io/cadence-productivity/`

Every `git push` automatically updates that **exact same link** — and all installed Desktop & Phone apps check for the new version automatically!

---

## Part 1: Publish to GitHub (Auto-Deployed via GitHub Pages)

1. Push your code from PowerShell:
   ```powershell
   cd C:\Users\thego\Desktop\agy-vido\productivity-pwa
   git add .
   git commit -m "chore: update Cadence"
   git push
   ```
2. On GitHub, go to **Settings → Pages → Build and deployment → Source → GitHub Actions** *(only needed once)*.
3. Wait ~1 minute for the **Actions** tab to turn green.

---

## Part 2: Install Like a Real App (Desktop & Phone)

### Windows / Mac Desktop (Chrome or Edge)
1. Open your permanent GitHub Pages link in Chrome or Edge.
2. Click the **Install App** button in the header (or the install icon in the right side of the address bar).
3. Cadence installs as its own standalone desktop window with Start Menu / Taskbar shortcuts (**Today**, **College**, **Calendar**).

### Android (Chrome)
1. Open your permanent link in **Chrome**.
2. Tap **⋮ → Add to home screen → Install**.

### iPhone / iPad (Safari)
1. Open your permanent link in **Safari**.
2. Tap **Share → Add to Home Screen → Add**.

---

## Part 3: How Updates Work (Zero New Links, Zero Data Loss)

Whenever you push an update to GitHub (`git push`), the live build emits a fresh `version.json` and Service Worker (`sw.js`). Every open Desktop and Phone copy checks for updates:
- When the app opens
- Whenever you switch back to the window/tab
- Every 5 minutes while online
- Anytime you click **Check for Updates** in the footer

When an update is ready, a green banner appears at the top:
> **New version available** — click **Update Now**

Clicking **Update Now** switches to the latest code in one click while keeping **100% of your saved `localStorage` data** safe.

---

## Part 4: Sharing & Optional `.exe` / `.apk` Packages

- **Easiest way to share with friends:** Click **Copy App Link / Share App** at the bottom of Cadence and send the single permanent link. Friends start on the clean Welcome Setup screen with zero pre-filled data.
- **Want a downloadable Android `.apk` or Windows installer package?** Because Cadence is a standards-compliant PWA with a stable `manifest.webmanifest` (`id`, `icons`, `shortcuts`), you can paste your permanent GitHub Pages URL into https://www.pwabuilder.com to generate signed Android (`.apk`/`.aab`) or Windows Store (`.msix`) packages without rewriting any code — and they still receive your web updates automatically!

---

## Part 5: Syncing Data Between Laptop & Phone (`v5`)

1. Tap **Sync** in the header on either device.
2. On the sender, **Show OTP / QR** displays:
   - An **Instant Offline QR** (when your workspace compresses into a single QR code — scans straight into your phone with no relay needed!).
   - A **6-digit live OTP** (end-to-end encrypted with ECDH P-256 + AES-256-GCM over WSS, locked to **2 devices max**).
3. On the receiver, either scan the QR with your phone camera or tap **Sync → Enter OTP**.
4. Confirm **Send Data Now** (on sender) → **Smart Merge (Keep Both)** (on receiver) so new habits, tasks, reminders, classes, and XP from both devices are combined without overwriting existing entries. *(Use **Replace All** only if you intentionally want a clean mirror.)*
5. **Offline fallback:** Tap **File Backup** inside Sync to export/import `.json` backups anytime — **Merge .json** and **Smart Merge Code** also combine both devices cleanly.
6. **Heads-up:** Since Cadence is currently 100% local (`localStorage`, no cloud server yet), new entries won't appear automatically on the other device in real time — just tap **Sync → Smart Merge (Keep Both)** whenever you want to combine progress across laptop and phone.
