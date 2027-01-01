export function formatDeadlineDateTime(epochMs: number): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(epochMs));
}

export function formatTimeRange(startMs: number, endMs: number): string {
  const datePart = new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(startMs));

  const timeFmt = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });

  return `${datePart} • ${timeFmt.format(new Date(startMs))} – ${timeFmt.format(new Date(endMs))}`;
}

export function formatRelativeCountdown(
  targetMs: number,
  nowMs: number = Date.now(),
): string {
  const diffMs = targetMs - nowMs;
  const absMs = Math.abs(diffMs);

  const totalMinutes = Math.floor(absMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  let span: string;
  if (days > 0) {
    span = hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  } else if (hours > 0) {
    span = minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  } else if (minutes > 0) {
    span = `${minutes}m`;
  } else {
    return diffMs >= 0 ? "Due now" : "Just passed";
  }

  return diffMs >= 0 ? `in ${span}` : `${span} overdue`;
}

export function formatSyncAge(
  lastSyncMs?: number,
  nowMs: number = Date.now(),
): string {
  if (!lastSyncMs) return "Never synced";
  const diffSec = Math.max(0, Math.floor((nowMs - lastSyncMs) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function formatGradePercent(grade?: number): string | null {
  if (grade === undefined || Number.isNaN(grade)) return null;
  const pct = Math.round(grade * 100);
  return `${pct}%`;
}

export function formatLeadTimeLabel(minutes: number): string {
  if (minutes >= 1440 && minutes % 1440 === 0) {
    const days = minutes / 1440;
    return `${days} day${days > 1 ? "s" : ""}`;
  }
  if (minutes >= 60 && minutes % 60 === 0) {
    const hrs = minutes / 60;
    return `${hrs} hour${hrs > 1 ? "s" : ""}`;
  }
  return `${minutes} min`;
}
