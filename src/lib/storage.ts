import {
  DEFAULT_PREFERENCES,
  MAX_NOTIFICATION_LEDGER_AGE_MS,
  PREFS_SYNC_KEY,
  STORAGE_KEY,
} from "./constants";
import { deriveAssignmentStatus, parseDegreeHomeCalendar } from "./parser";
import type {
  Assignment,
  CustomDeadline,
  CustomDeadlineCategory,
  ExtensionStorageSchema,
  NotificationLedgerEntry,
  UserPreferences,
} from "./types";

export interface DeadlineShiftEvent {
  assignment: Assignment;
  previousDeadlineMs: number;
  newDeadlineMs: number;
}

export interface MergeResult {
  nextState: ExtensionStorageSchema;
  newAssignments: Assignment[];
  deadlineShifts: DeadlineShiftEvent[];
  rawItemCount: number;
  skippedCount: number;
}

export function createEmptyState(): ExtensionStorageSchema {
  return {
    schemaVersion: 1,
    courses: {},
    assignments: {},
    liveEvents: {},
    customDeadlines: {},
    notificationLedger: {},
    syncState: {
      isSessionLikelyExpired: false,
    },
    preferences: { ...DEFAULT_PREFERENCES },
  };
}

export function normalizeState(raw: unknown): ExtensionStorageSchema {
  const empty = createEmptyState();
  if (!raw || typeof raw !== "object") return empty;

  const candidate = raw as Partial<ExtensionStorageSchema>;
  return {
    schemaVersion: 1,
    courses: candidate.courses ?? {},
    assignments: candidate.assignments ?? {},
    liveEvents: candidate.liveEvents ?? {},
    customDeadlines: candidate.customDeadlines ?? {},
    notificationLedger: candidate.notificationLedger ?? {},
    syncState: {
      ...empty.syncState,
      ...(candidate.syncState ?? {}),
    },
    preferences: {
      ...DEFAULT_PREFERENCES,
      ...(candidate.preferences ?? {}),
      notificationLeadMinutes:
        Array.isArray(candidate.preferences?.notificationLeadMinutes)
          ? candidate.preferences.notificationLeadMinutes
          : DEFAULT_PREFERENCES.notificationLeadMinutes,
      hiddenCourseIds: Array.isArray(candidate.preferences?.hiddenCourseIds)
        ? candidate.preferences.hiddenCourseIds
        : [],
    },
  };
}

export function mergeParsedCalendarIntoState(
  prevState: ExtensionStorageSchema,
  rawPayload: unknown,
  capturedAtMs: number = Date.now(),
  options: {
    syncMode?: "passive" | "background";
    degreeContext?: ExtensionStorageSchema["syncState"]["degreeContext"];
  } = {},
): MergeResult {
  const parsed = parseDegreeHomeCalendar(rawPayload, capturedAtMs);
  const hadPriorSync =
    prevState.syncState.lastPassiveSyncMs !== undefined ||
    prevState.syncState.lastBackgroundSyncMs !== undefined;

  const nextCourses = { ...prevState.courses };
  for (const course of parsed.courses) {
    nextCourses[course.id] = course;
  }

  const nextAssignments: Record<string, Assignment> = { ...prevState.assignments };
  const newAssignments: Assignment[] = [];
  const deadlineShifts: DeadlineShiftEvent[] = [];

  for (const incoming of parsed.assignments) {
    const existing = prevState.assignments[incoming.id];

    if (!existing) {
      nextAssignments[incoming.id] = incoming;
      if (hadPriorSync && !incoming.isComplete && incoming.deadlineMs > capturedAtMs) {
        newAssignments.push(incoming);
      }
      continue;
    }

    const deadlineHistory = [...existing.deadlineHistory];
    const shifted = Math.abs(existing.deadlineMs - incoming.deadlineMs) >= 60_000;

    if (shifted) {
      deadlineHistory.push({
        previousDeadlineMs: existing.deadlineMs,
        newDeadlineMs: incoming.deadlineMs,
        detectedAtMs: capturedAtMs,
      });
    }

    const merged: Assignment = {
      ...incoming,
      deadlineHistory,
    };

    nextAssignments[incoming.id] = merged;

    if (shifted && !merged.isComplete) {
      deadlineShifts.push({
        assignment: merged,
        previousDeadlineMs: existing.deadlineMs,
        newDeadlineMs: incoming.deadlineMs,
      });
    }
  }

  const nextLiveEvents = { ...prevState.liveEvents };
  for (const event of parsed.liveEvents) {
    nextLiveEvents[event.id] = event;
  }

  // Re-evaluate time-dependent statuses for all cached assignments
  for (const [id, assignment] of Object.entries(nextAssignments)) {
    nextAssignments[id] = {
      ...assignment,
      status: deriveAssignmentStatus(
        {
          isComplete: assignment.isComplete,
          isOverdue: assignment.isOverdue,
          progressState: assignment.progressState,
          deadlineMs: assignment.deadlineMs,
        },
        capturedAtMs,
      ),
    };
  }

  const prunedLedger: Record<string, NotificationLedgerEntry> = {};
  for (const [key, entry] of Object.entries(prevState.notificationLedger)) {
    if (capturedAtMs - entry.sentAtMs <= MAX_NOTIFICATION_LEDGER_AGE_MS) {
      prunedLedger[key] = entry;
    }
  }

  const syncMode = options.syncMode ?? "passive";
  const nextState: ExtensionStorageSchema = {
    ...prevState,
    courses: nextCourses,
    assignments: nextAssignments,
    liveEvents: nextLiveEvents,
    notificationLedger: prunedLedger,
    syncState: {
      ...prevState.syncState,
      lastPassiveSyncMs:
        syncMode === "passive"
          ? capturedAtMs
          : prevState.syncState.lastPassiveSyncMs,
      lastBackgroundSyncMs:
        syncMode === "background"
          ? capturedAtMs
          : prevState.syncState.lastBackgroundSyncMs,
      lastBackgroundError:
        syncMode === "background"
          ? undefined
          : prevState.syncState.lastBackgroundError,
      degreeContext: options.degreeContext ?? prevState.syncState.degreeContext,
      lastItemCount: parsed.rawItemCount,
      lastSkippedCount: parsed.skippedCount,
      lastParseError: undefined,
      isSessionLikelyExpired: false,
    },
  };

  return {
    nextState,
    newAssignments,
    deadlineShifts,
    rawItemCount: parsed.rawItemCount,
    skippedCount: parsed.skippedCount,
  };
}

let writeQueue: Promise<unknown> = Promise.resolve();

function withStorageLock<T>(task: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(task, task);
  writeQueue = next.catch(() => undefined);
  return next;
}

export async function getStorageState(): Promise<ExtensionStorageSchema> {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  const state = normalizeState(result[STORAGE_KEY]);

  // Best-effort merge of cross-device synced preferences if present
  try {
    const synced = await chrome.storage.sync.get(PREFS_SYNC_KEY);
    if (synced[PREFS_SYNC_KEY] && typeof synced[PREFS_SYNC_KEY] === "object") {
      state.preferences = {
        ...state.preferences,
        ...(synced[PREFS_SYNC_KEY] as Partial<UserPreferences>),
      };
    }
  } catch {
    // Ignore if sync storage is unavailable
  }

  return state;
}

export async function saveStorageState(
  state: ExtensionStorageSchema,
): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
}

export function mutateStorageState<T>(
  mutator: (state: ExtensionStorageSchema) => {
    nextState: ExtensionStorageSchema;
    result: T;
  },
): Promise<T> {
  return withStorageLock(async () => {
    const current = await getStorageState();
    const { nextState, result } = mutator(current);
    await saveStorageState(nextState);
    return result;
  });
}

export async function updatePreferences(
  patch: Partial<UserPreferences>,
): Promise<ExtensionStorageSchema> {
  const updated = await mutateStorageState((current) => {
    const nextState: ExtensionStorageSchema = {
      ...current,
      preferences: {
        ...current.preferences,
        ...patch,
      },
    };
    return { nextState, result: nextState };
  });

  // Mirror preferences to chrome.storage.sync for cross-device consistency
  try {
    await chrome.storage.sync.set({ [PREFS_SYNC_KEY]: updated.preferences });
  } catch {
    // Ignore quota or sync-disabled errors
  }

  return updated;
}

export async function addCustomDeadline(input: {
  title: string;
  courseName: string;
  category: CustomDeadlineCategory;
  deadlineMs: number;
  url?: string;
}): Promise<ExtensionStorageSchema> {
  const id = `custom:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
  const entry: CustomDeadline = {
    id,
    title: input.title.trim(),
    courseName: input.courseName.trim() || "BITS Pilani",
    category: input.category,
    deadlineMs: input.deadlineMs,
    url: input.url?.trim() || undefined,
    isComplete: false,
    createdAtMs: Date.now(),
  };

  return mutateStorageState((current) => {
    const nextState: ExtensionStorageSchema = {
      ...current,
      customDeadlines: {
        ...current.customDeadlines,
        [id]: entry,
      },
    };
    return { nextState, result: nextState };
  });
}

export async function toggleCustomDeadlineComplete(
  id: string,
): Promise<ExtensionStorageSchema> {
  return mutateStorageState((current) => {
    const existing = current.customDeadlines[id];
    if (!existing) return { nextState: current, result: current };
    const nextState: ExtensionStorageSchema = {
      ...current,
      customDeadlines: {
        ...current.customDeadlines,
        [id]: { ...existing, isComplete: !existing.isComplete },
      },
    };
    return { nextState, result: nextState };
  });
}

export async function deleteCustomDeadline(
  id: string,
): Promise<ExtensionStorageSchema> {
  return mutateStorageState((current) => {
    const nextCustom = { ...current.customDeadlines };
    delete nextCustom[id];
    const nextState: ExtensionStorageSchema = {
      ...current,
      customDeadlines: nextCustom,
    };
    return { nextState, result: nextState };
  });
}

export async function clearAllTrackerData(): Promise<ExtensionStorageSchema> {
  return mutateStorageState((current) => {
    const nextState: ExtensionStorageSchema = {
      ...createEmptyState(),
      customDeadlines: current.customDeadlines,
      preferences: current.preferences,
    };
    return { nextState, result: nextState };
  });
}

export function buildAnonymizedDiagnostics(state: ExtensionStorageSchema): string {
  const courseList = Object.values(state.courses).map((c, idx) => ({
    index: idx + 1,
    name: c.name,
    lastSyncedAtMs: c.lastSyncedAtMs,
  }));

  const statusCounts: Record<string, number> = {};
  const typeCounts: Record<string, number> = {};

  for (const a of Object.values(state.assignments)) {
    statusCounts[a.status] = (statusCounts[a.status] ?? 0) + 1;
    typeCounts[a.assignmentType] = (typeCounts[a.assignmentType] ?? 0) + 1;
  }

  // Strip degreeContext (userId/degreeId) from anonymized diagnostics
  const { degreeContext: _redacted, ...safeSyncState } = state.syncState;

  return JSON.stringify(
    {
      schemaVersion: state.schemaVersion,
      exportedAt: new Date().toISOString(),
      syncState: {
        ...safeSyncState,
        hasDegreeContext: Boolean(state.syncState.degreeContext),
      },
      counts: {
        courses: courseList.length,
        assignments: Object.keys(state.assignments).length,
        liveEvents: Object.keys(state.liveEvents).length,
        byStatus: statusCounts,
        byAssignmentType: typeCounts,
      },
      courses: courseList,
      preferences: state.preferences,
    },
    null,
    2,
  );
}
