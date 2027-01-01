# BITS Assignment Tracker (Chrome Extension — Manifest V3)

A local-first, privacy-respecting Chrome Extension for students enrolled in the **BITS Pilani B.Sc. Computer Science** programme on Coursera.

> **Disclaimer:** This is an independent, open-source student project and is not affiliated with, endorsed by, or officially connected to BITS Pilani or Coursera.

---

## Quick Install Guide (Chrome, Brave, Edge, Arc)

No coding or Node.js required — installation takes under **60 seconds**.

### Step 1: Download & Extract the Extension
1. Go to the [**Latest Release**](https://github.com/Sudharsan-Parthasarathi/bits-assignment-tracker/releases/latest) page and download **`bits-assignment-tracker-1.0.0-chrome.zip`** under **Assets** *(do **not** download `Source code (zip)` or click the green `<> Code` button)*.
2. Right-click the downloaded `.zip` file and choose **Extract All...** (Windows) or double-click to unzip (macOS).
3. Keep the extracted folder in a permanent location (for example, `Documents/bits-assignment-tracker`) — **do not delete it**, as Chrome loads the extension directly from this folder.

![Step 1a: Download bits-assignment-tracker-1.0.0-chrome.zip from Releases](./docs/images/step-0-download-release.png)

![Step 1b: Right-click the downloaded .zip file and click Extract All...](./docs/images/step-0b-extract-all.png)

---

### Step 2: Enable Developer Mode & Load Unpacked
1. Copy the extensions page URL below (click the **Copy** icon on the right), paste it into a new Chrome tab, and press **Enter** *(browsers block clicking `chrome://` links directly from GitHub for security)*:
   ```text
   chrome://extensions
   ```
2. Turn **ON** the **Developer mode** toggle in the top-right corner.
3. Click **Load unpacked** in the top-left corner.

![Step 2a: Open chrome://extensions, turn on Developer mode, and click Load unpacked](./docs/images/step-1-load-unpacked.png)

4. In the file picker, select the **entire extracted folder** (`bits-assignment-tracker-1.0.0-chrome`) and click **Select Folder**.

![Step 2b: Select the entire extracted folder and click Select Folder](./docs/images/step-1b-select-folder.png)

---

### Step 3: Verify & Pin to Your Chrome Toolbar
1. Once loaded, **BITS Assignment Tracker** will appear in your extensions list.
2. Click the **Extensions puzzle icon (`🧩`)** in Chrome's top-right toolbar and **Pin** **BITS Assignment Tracker** for 1-click access.

![Step 2: Extension loaded and pinned in Chrome toolbar](./docs/images/step-2-extension-loaded.png)

---

### Step 4: One-Time Sync on Coursera
1. Click the pinned **BITS Assignment Tracker** icon in your toolbar.
2. Click **Open BITS Degree Home** while signed in to Coursera.

<p align="center">
  <img src="./docs/images/step-3-first-sync.png" alt="Step 3: Click Open BITS Degree Home once to sync" width="420" />
</p>

After this one-time visit, your graded assignments, exams, grades, and live sessions populate automatically — you can close the Coursera tab and the extension will silently auto-sync every 4 hours whenever Chrome is open!

---

## Using the Dashboard

Click the pinned extension icon anytime to see your full semester workload at a glance:

![Step 4: Live BITS Assignment Tracker dashboard over Coursera](./docs/images/step-4-live-dashboard.png)

### Key Features
- **Graded, Staff-Graded & Exam Focus:** Automatically prioritizes graded assignments, staff-graded quizzes, and exams (**Exam** badge) while keeping ungraded practice quizzes behind an optional **Practice** toggle.
- **Up Next Hero Card:** Always highlights your single most urgent deadline (or an imminent live session) at the top.
- **7-Day Workload Strip:** Click any day chip to filter deadlines and live sessions for that date.
- **Needs Retry Surfacing:** Failed graded quizzes stay surfaced with a **Retry** badge and filter so you never miss a retake.
- **Live Sessions Tab:** View upcoming faculty live sessions with countdowns and 1-click **Join** links.
- **Grades Tab:** Track per-course graded completion bars and average scores across all your BITS courses.
- **Custom Deadlines (`+ Add`):** Add BITS term-end exams, slot booking deadlines, or personal milestones — included in notifications and badge counts.
- **Smart Notifications:** Configurable reminders (default: **24h, 12h, 1h** before deadlines; **15m** before live sessions), deadline-change alerts, and **Open / Snooze 1h** action buttons.
- **Dark Mode & Shortcuts:** Toggle Light/Dark/System theme; press **`/`** to focus search and **`Esc`** to reset filters.
- **Export Anytime:** Open **Settings (`⚙`)** to export deadlines to **CSV** (Excel/Notion) or **`.ics`** (Apple/Google Calendar), or hide completed courses like Orientation.

---

## Privacy & Security
- **Zero credentials:** Never asks for your Coursera email or password.
- **No cookie extraction:** Never reads or transmits session cookies.
- **100% local-first:** All course and assignment data stays on your device in `chrome.storage.local` (preferences mirror via `chrome.storage.sync`). No external servers are used.

---

## FAQ & Troubleshooting

- **Do I need to keep the Coursera tab open?**
  No. Visit your BITS Degree Home page once; after that, the extension auto-syncs in the background every 4 hours while Chrome is open.
- **Will it notify me if Chrome is completely closed?**
  Chrome extensions only run while Chrome is open. As soon as you reopen Chrome, it runs a catch-up sync immediately. For offline/phone alerts, you can export `.ics` from Settings or use Coursera's Calendar Sync with Google Calendar.
- **My dashboard says "Session expired" — what should I do?**
  Click **Open Coursera** in the banner and sign back in; syncing resumes automatically.

---

## Build From Source (For Developers)

```bash
git clone https://github.com/Sudharsan-Parthasarathi/bits-assignment-tracker.git
cd bits-assignment-tracker
npm install
npm test
npm run typecheck
npm run build
```

Then load `.output/chrome-mv3` via `chrome://extensions` → **Load unpacked**.

To package a release `.zip`:
```bash
npm run zip
```

## License
[MIT](./LICENSE)
