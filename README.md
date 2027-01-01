# BITS Assignment Tracker (Chrome Extension — Manifest V3)

A local-first, privacy-respecting Chrome Extension for students enrolled in the **BITS Pilani B.Sc. Computer Science** programme on Coursera.

> **Disclaimer:** This is an independent, open-source student project and is not affiliated with, endorsed by, or officially connected to BITS Pilani or Coursera.

## Features

- **Zero-Setup Passive Sync + Background Auto-Sync:** Visit your [BITS Degree Home](https://www.coursera.org/degrees/bachelor-of-science-computer-science-bits/home) once while logged in; the extension captures your graded assignments, exams, grades, and live sessions and silently refreshes in the background (default every 4 hours) whenever Chrome is open — no Coursera tab required.
- **Graded, Staff-Graded & Exam Focus:** Automatically prioritizes graded assignments, staff-graded quizzes, and exams (with visual **Exam** and **Needs Retry** badges), while keeping ungraded practice quizzes behind an optional toggle.
- **Single-Click Dashboard:**
  - **Up Next Hero Card** for your single most urgent deadline or imminent live session.
  - **7-Day Workload Strip** to spot heavy deadline clusters and filter by day.
  - **Date vs. Collapsible Course-Wise Grouping** with per-course color coding.
  - **Live Sessions Tab** with countdowns and one-click Zoom join links.
  - **Grades & Course Progress Tab** showing graded completion bars and average scores per course.
  - **Custom Deadlines (`+ Add`)** for BITS term-end exams, slot bookings, and personal milestones.
  - **Dark Mode** (`System` / `Light` / `Dark`) and keyboard shortcuts (`/` to search, `Esc` to reset).
- **Smart Chrome Notifications:** Configurable reminders (default: 24h, 12h, and 1h before deadlines; 15m before live sessions), deadline-change alerts, and **Open / Snooze 1h** action buttons.
- **Export & Privacy First:** One-click export to **CSV** or **`.ics`** (iCal). Never asks for passwords, never stores cookies, and never sends personal data to external servers.

## Install in Chrome (Unpacked)

### From a GitHub Release (Recommended for Students)
1. Download the latest `.zip` from the [Releases](https://github.com/Sudharsan-Parthasarathi/bits-assignment-tracker/releases) page and unzip it.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the unzipped folder.
5. Open your BITS Coursera Degree Home page once while signed in — your dashboard populates automatically!

### Build From Source
```bash
npm install
npm test
npm run typecheck
npm run build
```
Then load `.output/chrome-mv3` via `chrome://extensions` → **Load unpacked**.

## Packaging a Release Zip
```bash
npm run zip
```

## License
[MIT](./LICENSE)
