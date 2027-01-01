import type { ThemePreference } from "./types";

export function resolveIsDark(theme: ThemePreference): boolean {
  if (theme === "dark") return true;
  if (theme === "light") return false;
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

export function applyThemeToDocument(theme: ThemePreference): boolean {
  const isDark = resolveIsDark(theme);
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle("dark", isDark);
  }
  return isDark;
}

const COURSE_DOT_CLASSES = [
  "bg-indigo-500",
  "bg-emerald-500",
  "bg-amber-500",
  "bg-rose-500",
  "bg-sky-500",
  "bg-violet-500",
  "bg-teal-500",
  "bg-orange-500",
];

export function getCourseDotClass(courseKey: string): string {
  let hash = 0;
  for (let i = 0; i < courseKey.length; i++) {
    hash = (hash * 31 + courseKey.charCodeAt(i)) >>> 0;
  }
  return COURSE_DOT_CLASSES[hash % COURSE_DOT_CLASSES.length] ?? "bg-indigo-500";
}

export function getLocalDayKey(epochMs: number): string {
  const d = new Date(epochMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export interface DayChip {
  key: string;
  weekday: string;
  dayNum: number;
  isToday: boolean;
}

export function getNext7Days(nowMs: number): DayChip[] {
  const start = new Date(nowMs);
  start.setHours(0, 0, 0, 0);
  const weekdayFmt = new Intl.DateTimeFormat(undefined, { weekday: "short" });

  const days: DayChip[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
    days.push({
      key: getLocalDayKey(d.getTime()),
      weekday: weekdayFmt.format(d).slice(0, 2),
      dayNum: d.getDate(),
      isToday: i === 0,
    });
  }
  return days;
}
