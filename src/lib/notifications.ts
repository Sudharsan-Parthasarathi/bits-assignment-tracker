import { BITS_HOME_URL, DUE_SOON_WINDOW_MS } from "./constants";
import { formatDeadlineDateTime, formatLeadTimeLabel } from "./format";
import type {
  Assignment,
  ExtensionStorageSchema,
  NotificationLedgerEntry,
} from "./types";

export interface PendingNotification {
  id: string;
  title: string;
  message: string;
  url: string;
  ledgerKeysToMark: string[];
}

export interface BadgeSummary {
  text: string;
  color: string;
  overdueCount: number;
  dueSoonCount: number;
}

export function isAssignmentVisible(
  assignment: Assignment,
  prefs: ExtensionStorageSchema["preferences"],
): boolean {
  if (!prefs.showPracticeQuizzes && !assignment.isGraded) return false;
  if (!prefs.showDismissed && assignment.isDismissed) return false;
  if (prefs.hiddenCourseIds.includes(assignment.courseId)) return false;
  return true;
}

export function computePendingNotifications(
  state: ExtensionStorageSchema,
  nowMs: number = Date.now(),
): PendingNotification[] {
  const notifications: PendingNotification[] = [];
  const { preferences, notificationLedger } = state;

  // Sort lead times ascending (smallest/most urgent first, e.g. [60, 720, 1440])
  const sortedLeads = [...preferences.notificationLeadMinutes]
    .filter((m) => Number.isFinite(m) && m > 0)
    .sort((a, b) => a - b);

  if (sortedLeads.length > 0) {
    for (const assignment of Object.values(state.assignments)) {
      if (assignment.isComplete) continue;
      if (!isAssignmentVisible(assignment, preferences)) continue;

      const remainingMs = assignment.deadlineMs - nowMs;
      if (remainingMs <= 0) continue;

      // Find all thresholds that have been crossed for this deadline
      const crossedLeads = sortedLeads.filter(
        (leadMin) => remainingMs <= leadMin * 60_000,
      );
      if (crossedLeads.length === 0) continue;

      // Most urgent crossed threshold is index 0
      const urgentLead = crossedLeads[0]!;
      const urgentKey = `assign:${assignment.id}:${urgentLead}:${assignment.deadlineMs}`;

      if (notificationLedger[urgentKey]) {
        continue;
      }

      // Mark all crossed thresholds so coarser ones don't fire later
      const ledgerKeysToMark = crossedLeads.map(
        (lead) => `assign:${assignment.id}:${lead}:${assignment.deadlineMs}`,
      );

      notifications.push({
        id: urgentKey,
        title: `Due in ≤ ${formatLeadTimeLabel(urgentLead)} • ${assignment.courseName}`,
        message: `${assignment.name} (Due ${formatDeadlineDateTime(assignment.deadlineMs)})`,
        url: assignment.url,
        ledgerKeysToMark,
      });
    }
  }

  if (sortedLeads.length > 0) {
    for (const custom of Object.values(state.customDeadlines)) {
      if (custom.isComplete) continue;
      const remainingMs = custom.deadlineMs - nowMs;
      if (remainingMs <= 0) continue;

      const crossedLeads = sortedLeads.filter(
        (leadMin) => remainingMs <= leadMin * 60_000,
      );
      if (crossedLeads.length === 0) continue;

      const urgentLead = crossedLeads[0]!;
      const urgentKey = `custom:${custom.id}:${urgentLead}:${custom.deadlineMs}`;
      if (notificationLedger[urgentKey]) continue;

      const ledgerKeysToMark = crossedLeads.map(
        (lead) => `custom:${custom.id}:${lead}:${custom.deadlineMs}`,
      );

      notifications.push({
        id: urgentKey,
        title: `Due in ≤ ${formatLeadTimeLabel(urgentLead)} • ${custom.courseName}`,
        message: `${custom.title} (Due ${formatDeadlineDateTime(custom.deadlineMs)})`,
        url: custom.url || BITS_HOME_URL,
        ledgerKeysToMark,
      });
    }
  }

  if (preferences.notifyOnLiveEvents && preferences.liveEventLeadMinutes > 0) {
    const leadMs = preferences.liveEventLeadMinutes * 60_000;
    for (const event of Object.values(state.liveEvents)) {
      if (!preferences.showDismissed && event.isDismissed) continue;
      if (preferences.hiddenCourseIds.includes(event.courseId)) continue;

      const remainingMs = event.startTimeMs - nowMs;
      if (remainingMs <= 0 || remainingMs > leadMs) continue;

      const key = `event:${event.id}:${preferences.liveEventLeadMinutes}:${event.startTimeMs}`;
      if (notificationLedger[key]) continue;

      notifications.push({
        id: key,
        title: `Live Session in ≤ ${formatLeadTimeLabel(preferences.liveEventLeadMinutes)}`,
        message: `${event.title} (${event.courseName})`,
        url: event.eventUrl,
        ledgerKeysToMark: [key],
      });
    }
  }

  return notifications;
}

export function applyNotificationLedgerUpdates(
  ledger: Record<string, NotificationLedgerEntry>,
  fired: PendingNotification[],
  nowMs: number,
): Record<string, NotificationLedgerEntry> {
  const next = { ...ledger };
  for (const item of fired) {
    for (const key of item.ledgerKeysToMark) {
      next[key] = {
        key,
        sentAtMs: nowMs,
        url: item.url,
        title: item.title,
        message: item.message,
      };
    }
  }
  return next;
}

export function computeBadgeSummary(
  state: ExtensionStorageSchema,
  nowMs: number = Date.now(),
): BadgeSummary {
  let overdueCount = 0;
  let dueSoonCount = 0;

  for (const assignment of Object.values(state.assignments)) {
    if (assignment.isComplete) continue;
    if (!isAssignmentVisible(assignment, state.preferences)) continue;

    if (assignment.isOverdue || nowMs > assignment.deadlineMs) {
      overdueCount += 1;
    } else if (assignment.deadlineMs - nowMs <= DUE_SOON_WINDOW_MS) {
      dueSoonCount += 1;
    }
  }

  for (const custom of Object.values(state.customDeadlines)) {
    if (custom.isComplete) continue;
    if (nowMs > custom.deadlineMs) {
      overdueCount += 1;
    } else if (custom.deadlineMs - nowMs <= DUE_SOON_WINDOW_MS) {
      dueSoonCount += 1;
    }
  }

  const urgentTotal = overdueCount + dueSoonCount;
  if (urgentTotal === 0) {
    return { text: "", color: "#2563EB", overdueCount: 0, dueSoonCount: 0 };
  }

  return {
    text: urgentTotal > 99 ? "99+" : String(urgentTotal),
    color: overdueCount > 0 ? "#DC2626" : "#D97706",
    overdueCount,
    dueSoonCount,
  };
}
