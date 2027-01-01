import { isAssignmentVisible } from "./notifications";
import type { ExtensionStorageSchema } from "./types";

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportStateToCsv(state: ExtensionStorageSchema): string {
  const rows: string[][] = [
    [
      "Type",
      "Course",
      "Title",
      "Status",
      "Due / Start (ISO UTC)",
      "Grade (%)",
      "URL",
    ],
  ];

  const assignments = Object.values(state.assignments)
    .filter((a) => isAssignmentVisible(a, state.preferences))
    .sort((a, b) => a.deadlineMs - b.deadlineMs);

  for (const a of assignments) {
    rows.push([
      a.isGraded ? "Graded Assignment" : "Practice",
      a.courseName,
      a.name,
      a.progressState === "PROGRESS_STATE_FAILED" ? "Needs Retry" : a.status,
      new Date(a.deadlineMs).toISOString(),
      a.grade !== undefined ? String(Math.round(a.grade * 100)) : "",
      a.url,
    ]);
  }

  const customItems = Object.values(state.customDeadlines).sort(
    (a, b) => a.deadlineMs - b.deadlineMs,
  );

  for (const c of customItems) {
    rows.push([
      `Custom (${c.category})`,
      c.courseName,
      c.title,
      c.isComplete ? "completed" : "upcoming",
      new Date(c.deadlineMs).toISOString(),
      "",
      c.url ?? "",
    ]);
  }

  const events = Object.values(state.liveEvents)
    .filter((e) => !state.preferences.hiddenCourseIds.includes(e.courseId))
    .sort((a, b) => a.startTimeMs - b.startTimeMs);

  for (const e of events) {
    rows.push([
      "Live Session",
      e.courseName,
      e.title,
      "scheduled",
      new Date(e.startTimeMs).toISOString(),
      "",
      e.eventUrl,
    ]);
  }

  return rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
}

function formatIcsUtc(epochMs: number): string {
  const d = new Date(epochMs);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

export function exportStateToIcs(
  state: ExtensionStorageSchema,
  nowMs: number = Date.now(),
): string {
  const dtStamp = formatIcsUtc(nowMs);
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//BITS Assignment Tracker//Chrome Extension//EN",
    "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:BITS B.Sc. CS Deadlines",
  ];

  const assignments = Object.values(state.assignments)
    .filter((a) => !a.isComplete && isAssignmentVisible(a, state.preferences))
    .sort((a, b) => a.deadlineMs - b.deadlineMs);

  for (const a of assignments) {
    const startMs = Math.max(0, a.deadlineMs - 30 * 60_000);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${escapeIcsText(a.id)}@bits-tracker`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${formatIcsUtc(startMs)}`,
      `DTEND:${formatIcsUtc(a.deadlineMs)}`,
      `SUMMARY:${escapeIcsText(`[${a.courseName}] ${a.name}`)}`,
      `DESCRIPTION:${escapeIcsText(`Course: ${a.courseName}\nOpen: ${a.url}`)}`,
      `URL:${a.url}`,
      "END:VEVENT",
    );
  }

  for (const c of Object.values(state.customDeadlines)) {
    if (c.isComplete) continue;
    const startMs = Math.max(0, c.deadlineMs - 30 * 60_000);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${escapeIcsText(c.id)}@bits-tracker`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${formatIcsUtc(startMs)}`,
      `DTEND:${formatIcsUtc(c.deadlineMs)}`,
      `SUMMARY:${escapeIcsText(`[${c.courseName}] ${c.title}`)}`,
      `DESCRIPTION:${escapeIcsText(`Category: ${c.category}${c.url ? `\nLink: ${c.url}` : ""}`)}`,
      ...(c.url ? [`URL:${c.url}`] : []),
      "END:VEVENT",
    );
  }

  for (const e of Object.values(state.liveEvents)) {
    if (e.endTimeMs < nowMs) continue;
    if (state.preferences.hiddenCourseIds.includes(e.courseId)) continue;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${escapeIcsText(e.id)}@bits-tracker`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${formatIcsUtc(e.startTimeMs)}`,
      `DTEND:${formatIcsUtc(e.endTimeMs)}`,
      `SUMMARY:${escapeIcsText(`[Live] ${e.title}`)}`,
      `DESCRIPTION:${escapeIcsText(`Course: ${e.courseName}\nJoin: ${e.eventUrl}`)}`,
      `URL:${e.eventUrl}`,
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
