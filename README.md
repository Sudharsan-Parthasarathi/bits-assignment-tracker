# BITS Assignment Tracker (Chrome Extension — Manifest V3)

A local-first, privacy-respecting Chrome Extension for students enrolled in the **BITS Pilani B.Sc. Computer Science** programme on Coursera.

> **Disclaimer:** This is an independent, open-source student project and is not affiliated with, endorsed by, or officially connected to BITS Pilani or Coursera.

---

## Quick Install Guide (Chrome, Brave, Edge, Arc)

No coding or Node.js required — installation takes under **60 seconds**.

### Step 1: Download & Extract the Extension
1. Go to the [**Releases**](https://github.com/Sudharsan-Parthasarathi/bits-assignment-tracker/releases) page and download the latest `bits-assignment-tracker-*.zip` file.
2. Right-click the downloaded `.zip` file and choose **Extract All...** (Windows) or double-click to unzip (macOS).
3. Move the extracted folder somewhere permanent (for example, `Documents/bits-assignment-tracker`) — **do not delete it**, as Chrome loads the extension directly from this folder.

![Step 1: Download and Extract the Release ZIP](./docs/images/step-1-download-unzip.svg)

---

### Step 2: Load Unpacked in Chrome
1. Open a new tab in Chrome and type **`chrome://extensions`** in the address bar, then press **Enter**.
2. Turn **ON** the **Developer mode** toggle in the top-right corner.
3. Click **Load unpacked** in the top-left corner and select the extracted folder (the one containing `manifest.json`).

![Step 2: Load Unpacked in Chrome Extensions](./docs/images/step-2-load-unpacked.svg)

---

### Step 3: Pin the Icon & Sync Once on Coursera
1. Click the **Extensions puzzle icon (`🧩`)** next to your Chrome address bar and click the **Pin** icon beside **BITS Assignment Tracker**.
2. Sign in to Coursera and open your [**BITS Degree Home**](https://www.coursera.org/degrees/bachelor-of-science-computer-science-bits/home) page **once**.
3. Your graded assignments, exams, grades, and live sessions will appear immediately — after this one-time visit, you can close the Coursera tab and the extension will silently auto-sync every 4 hours whenever Chrome is open!

![Step 3: Pin Extension and Sync Once on Coursera](./docs/images/step-3-pin-and-sync.svg)

---

## How to Use the Dashboard

Click the pinned **BITS Assignment Tracker** icon anytime to view your entire semester workload in one place:

![Dashboard Quick Tour](./docs/images/step-4-dashboard-tour.svg)

### Key Features
- **Graded, Staff-Graded & Exam Focus:** Automatically highlights graded assignments, staff-graded quizzes, and exams (**Exam** badge) while keeping ungraded practice quizzes hidden behind an optional **Practice** toggle.
- **Up Next Hero Card:** Always shows your single most urgent deadline (or a Live Session starting within 1 hour) at the top.
- **7-Day Workload Strip:** Click any day chip to filter deadlines (amber/red dots) and live sessions (teal dots) for that date.
- **Needs Retry Surfacing:** Failed graded quizzes stay surfaced with a **Retry** filter so you never miss a retake opportunity.
- **Live Sessions Tab:** View upcoming faculty live sessions with countdowns and 1-click **Join** links.
- **Grades Tab:** Track per-course graded completion bars and average scores across all your BITS courses.
- **Custom Deadlines (`+ Add`):** Add BITS term-end exams, slot booking deadlines, or personal milestones — included in notifications and badge counts.
- **Smart Notifications:** Configurable reminders (default: **24h, 12h, 1h** before deadlines; **15m** before live sessions), deadline-change alerts, and **Open / Snooze 1h** buttons.
- **Dark Mode & Shortcuts:** Toggle Light/Dark/System theme; press **`/`** to focus search and **`Esc`** to clear filters.
- **Export Anytime:** Open **Settings (`⚙`)** to export your deadlines and live sessions to **CSV** (Excel/Notion) or **`.ics`** (Apple/Google Calendar), or hide completed courses like Orientation.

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
  Chrome extensions only run while Chrome is open. As soon as you reopen Chrome, it runs a catch-up sync immediately. For offline/phone alerts, you can also export `.ics` from Settings or use Coursera's Calendar Sync with Google Calendar.
- **My dashboard says "Session expired" — what should I do?**
  Click **Open Coursera** in the banner and sign back into Coursera; syncing resumes automatically.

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
