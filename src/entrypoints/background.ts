import {
  ALARM_NAMES,
  BITS_HOME_URL,
  COURSERA_ORIGIN,
  DEGREE_CALENDAR_API_PATH,
  NOTIFICATION_SWEEP_PERIOD_MINUTES,
  STORAGE_KEY,
} from "../lib/constants";
import { formatDeadlineDateTime } from "../lib/format";
import {
  applyNotificationLedgerUpdates,
  computeBadgeSummary,
  computePendingNotifications,
  type PendingNotification,
} from "../lib/notifications";
import {
  getStorageState,
  mergeParsedCalendarIntoState,
  mutateStorageState,
} from "../lib/storage";
import type {
  DegreeRequestContext,
  ExtensionStorageSchema,
  RuntimeMessage,
} from "../lib/types";

const NOTIFICATION_ICON = "/icon/128.png";
const DEGREE_CALENDAR_ENDPOINT = `${COURSERA_ORIGIN}${DEGREE_CALENDAR_API_PATH}`;

async function ensureAlarms(state?: ExtensionStorageSchema): Promise<void> {
  const currentState = state ?? (await getStorageState());

  const existingSweep = await chrome.alarms.get(ALARM_NAMES.NOTIFICATION_SWEEP);
  if (!existingSweep) {
    await chrome.alarms.create(ALARM_NAMES.NOTIFICATION_SWEEP, {
      periodInMinutes: NOTIFICATION_SWEEP_PERIOD_MINUTES,
    });
  }

  const { enableBackgroundSync, backgroundSyncIntervalHours } =
    currentState.preferences;
  const targetMinutes = Math.max(60, Math.round(backgroundSyncIntervalHours * 60));

  if (!enableBackgroundSync) {
    await chrome.alarms.clear(ALARM_NAMES.BACKGROUND_SYNC);
    return;
  }

  const existingSync = await chrome.alarms.get(ALARM_NAMES.BACKGROUND_SYNC);
  if (!existingSync || existingSync.periodInMinutes !== targetMinutes) {
    await chrome.alarms.create(ALARM_NAMES.BACKGROUND_SYNC, {
      periodInMinutes: targetMinutes,
    });
  }
}

async function updateBadge(state: ExtensionStorageSchema): Promise<void> {
  const summary = computeBadgeSummary(state, Date.now());
  await chrome.action.setBadgeText({ text: summary.text });
  if (summary.text) {
    await chrome.action.setBadgeBackgroundColor({ color: summary.color });
  }
}

async function dispatchChromeNotifications(
  items: PendingNotification[],
): Promise<void> {
  for (const item of items) {
    try {
      await chrome.notifications.create(item.id, {
        type: "basic",
        iconUrl: NOTIFICATION_ICON,
        title: item.title,
        message: item.message,
        priority: 2,
        buttons: [{ title: "Open" }, { title: "Snooze 1h" }],
      });
    } catch (err) {
      console.warn("[BITS Tracker] Failed to create notification:", err);
    }
  }
}

async function runNotificationSweep(): Promise<void> {
  const nowMs = Date.now();
  const { fired, state } = await mutateStorageState((current) => {
    const pending = computePendingNotifications(current, nowMs);
    if (pending.length === 0) {
      return { nextState: current, result: { fired: [], state: current } };
    }

    const nextLedger = applyNotificationLedgerUpdates(
      current.notificationLedger,
      pending,
      nowMs,
    );
    const nextState: ExtensionStorageSchema = {
      ...current,
      notificationLedger: nextLedger,
    };
    return { nextState, result: { fired: pending, state: nextState } };
  });

  if (fired.length > 0) {
    await dispatchChromeNotifications(fired);
  }
  await updateBadge(state);
}

async function processCalendarPayload(
  payload: unknown,
  nowMs: number,
  options: {
    syncMode: "passive" | "background";
    degreeContext?: DegreeRequestContext;
  },
): Promise<{ rawItemCount: number; skippedCount: number }> {
  const mergeOutcome = await mutateStorageState((current) => {
    const merged = mergeParsedCalendarIntoState(current, payload, nowMs, options);
    const changeAlerts: PendingNotification[] = [];

    if (merged.nextState.preferences.notifyOnDeadlineChange) {
      for (const shift of merged.deadlineShifts) {
        if (
          !merged.nextState.preferences.showPracticeQuizzes &&
          !shift.assignment.isGraded
        ) {
          continue;
        }
        const key = `shift:${shift.assignment.id}:${shift.newDeadlineMs}`;
        if (!merged.nextState.notificationLedger[key]) {
          changeAlerts.push({
            id: key,
            title: `Deadline Changed • ${shift.assignment.courseName}`,
            message: `${shift.assignment.name} moved to ${formatDeadlineDateTime(shift.newDeadlineMs)}`,
            url: shift.assignment.url,
            ledgerKeysToMark: [key],
          });
        }
      }
    }

    if (merged.nextState.preferences.notifyOnNewAssignment) {
      const gradedNew = merged.newAssignments.filter(
        (a) => merged.nextState.preferences.showPracticeQuizzes || a.isGraded,
      );
      if (gradedNew.length === 1) {
        const item = gradedNew[0]!;
        const key = `new:${item.id}`;
        if (!merged.nextState.notificationLedger[key]) {
          changeAlerts.push({
            id: key,
            title: `New Assignment • ${item.courseName}`,
            message: `${item.name} — Due ${formatDeadlineDateTime(item.deadlineMs)}`,
            url: item.url,
            ledgerKeysToMark: [key],
          });
        }
      } else if (gradedNew.length > 1) {
        const key = `new-batch:${nowMs}`;
        changeAlerts.push({
          id: key,
          title: `${gradedNew.length} New BITS Assignments`,
          message: gradedNew
            .slice(0, 3)
            .map((a) => a.name)
            .join(", "),
          url: BITS_HOME_URL,
          ledgerKeysToMark: [key],
        });
      }
    }

    const finalState: ExtensionStorageSchema =
      changeAlerts.length > 0
        ? {
            ...merged.nextState,
            notificationLedger: applyNotificationLedgerUpdates(
              merged.nextState.notificationLedger,
              changeAlerts,
              nowMs,
            ),
          }
        : merged.nextState;

    return {
      nextState: finalState,
      result: {
        changeAlerts,
        rawItemCount: merged.rawItemCount,
        skippedCount: merged.skippedCount,
        state: finalState,
      },
    };
  });

  if (mergeOutcome.changeAlerts.length > 0) {
    await dispatchChromeNotifications(mergeOutcome.changeAlerts);
  }

  await ensureAlarms(mergeOutcome.state);
  await runNotificationSweep();
  return {
    rawItemCount: mergeOutcome.rawItemCount,
    skippedCount: mergeOutcome.skippedCount,
  };
}

type BackgroundSyncResult =
  | { ok: true; count: number }
  | { ok: false; reason: "no_context" | "auth_required" | "network_error"; error?: string };

async function runBackgroundCalendarSync(): Promise<BackgroundSyncResult> {
  const state = await getStorageState();
  const degreeContext = state.syncState.degreeContext;

  if (!degreeContext) {
    return { ok: false, reason: "no_context" };
  }

  try {
    const response = await fetch(DEGREE_CALENDAR_ENDPOINT, {
      method: "POST",
      credentials: "include",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        userId: degreeContext.userId,
        degreeId: degreeContext.degreeId,
      }),
    });

    if (response.status === 401 || response.status === 403) {
      await mutateStorageState((current) => ({
        nextState: {
          ...current,
          syncState: {
            ...current.syncState,
            isSessionLikelyExpired: true,
            lastBackgroundError: `Coursera returned ${response.status} — please sign in or open BITS Home.`,
          },
        },
        result: undefined,
      }));
      return { ok: false, reason: "auth_required" };
    }

    if (!response.ok) {
      const msg = `Background sync HTTP ${response.status}`;
      await mutateStorageState((current) => ({
        nextState: {
          ...current,
          syncState: {
            ...current.syncState,
            lastBackgroundError: msg,
          },
        },
        result: undefined,
      }));
      return { ok: false, reason: "network_error", error: msg };
    }

    const payload = await response.json();
    const { rawItemCount } = await processCalendarPayload(payload, Date.now(), {
      syncMode: "background",
    });

    return { ok: true, count: rawItemCount };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error";
    await mutateStorageState((current) => ({
      nextState: {
        ...current,
        syncState: {
          ...current.syncState,
          lastBackgroundError: msg,
        },
      },
      result: undefined,
    }));
    return { ok: false, reason: "network_error", error: msg };
  }
}

async function openOrRefreshBitsHome(): Promise<void> {
  const existingTabs = await chrome.tabs.query({
    url: `${BITS_HOME_URL}*`,
  });

  const existing = existingTabs[0];
  if (existing?.id !== undefined) {
    await chrome.tabs.update(existing.id, { active: true });
    if (existing.windowId !== undefined) {
      await chrome.windows.update(existing.windowId, { focused: true });
    }
    await chrome.tabs.reload(existing.id);
    return;
  }

  await chrome.tabs.create({ url: BITS_HOME_URL });
}

export default defineBackground(() => {
  chrome.runtime.onInstalled.addListener(() => {
    getStorageState()
      .then(async (state) => {
        await ensureAlarms(state);
        await updateBadge(state);
      })
      .catch((err) => console.warn("[BITS Tracker] onInstalled error:", err));
  });

  chrome.runtime.onStartup.addListener(() => {
    getStorageState()
      .then(async (state) => {
        await ensureAlarms(state);
        if (state.preferences.enableBackgroundSync && state.syncState.degreeContext) {
          await runBackgroundCalendarSync();
        } else {
          await runNotificationSweep();
        }
      })
      .catch((err) => console.warn("[BITS Tracker] onStartup error:", err));
  });

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM_NAMES.NOTIFICATION_SWEEP) {
      runNotificationSweep().catch((err) =>
        console.warn("[BITS Tracker] Sweep error:", err),
      );
    } else if (alarm.name === ALARM_NAMES.BACKGROUND_SYNC) {
      runBackgroundCalendarSync().catch((err) =>
        console.warn("[BITS Tracker] Background sync error:", err),
      );
    } else if (alarm.name.startsWith(ALARM_NAMES.SNOOZE_PREFIX)) {
      const originalId = alarm.name.slice(ALARM_NAMES.SNOOZE_PREFIX.length);
      getStorageState()
        .then((state) => {
          const entry = state.notificationLedger[originalId];
          if (!entry) return;
          return dispatchChromeNotifications([
            {
              id: `snoozed:${Date.now()}:${originalId}`,
              title: entry.title
                ? `Reminder • ${entry.title}`
                : "BITS Assignment Reminder",
              message: entry.message ?? "Your snoozed deadline reminder is due.",
              url: entry.url,
              ledgerKeysToMark: [],
            },
          ]);
        })
        .catch(() => undefined);
    }
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && changes[STORAGE_KEY]) {
      getStorageState()
        .then(async (state) => {
          await updateBadge(state);
          await ensureAlarms(state);
        })
        .catch(() => undefined);
    }
  });

  chrome.notifications.onClicked.addListener((notificationId) => {
    getStorageState()
      .then((state) => {
        const lookupId = notificationId.startsWith("snoozed:")
          ? notificationId.split(":").slice(2).join(":")
          : notificationId;
        const entry = state.notificationLedger[lookupId];
        const targetUrl = entry?.url || BITS_HOME_URL;
        return chrome.tabs.create({ url: targetUrl });
      })
      .then(() => chrome.notifications.clear(notificationId))
      .catch(() => undefined);
  });

  chrome.notifications.onButtonClicked.addListener(
    (notificationId, buttonIndex) => {
      const lookupId = notificationId.startsWith("snoozed:")
        ? notificationId.split(":").slice(2).join(":")
        : notificationId;

      if (buttonIndex === 0) {
        getStorageState()
          .then((state) => {
            const entry = state.notificationLedger[lookupId];
            return chrome.tabs.create({ url: entry?.url || BITS_HOME_URL });
          })
          .then(() => chrome.notifications.clear(notificationId))
          .catch(() => undefined);
      } else if (buttonIndex === 1) {
        chrome.alarms
          .create(`${ALARM_NAMES.SNOOZE_PREFIX}${lookupId}`, {
            delayInMinutes: 60,
          })
          .then(() => chrome.notifications.clear(notificationId))
          .catch(() => undefined);
      }
    },
  );

  chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
    if (!message || typeof message !== "object") return false;

    if (message.type === "DEGREE_CALENDAR_CAPTURED") {
      processCalendarPayload(message.payload, message.capturedAtMs || Date.now(), {
        syncMode: "passive",
        degreeContext: message.degreeContext,
      })
        .then(({ rawItemCount }) => sendResponse({ ok: true, count: rawItemCount }))
        .catch(async (err) => {
          const errorMessage =
            err instanceof Error ? err.message : "Failed to parse calendar";
          await mutateStorageState((current) => ({
            nextState: {
              ...current,
              syncState: {
                ...current.syncState,
                lastParseError: errorMessage,
              },
            },
            result: undefined,
          }));
          sendResponse({ ok: false, error: errorMessage });
        });
      return true;
    }

    if (message.type === "SYNC_NOW") {
      runBackgroundCalendarSync()
        .then(async (result) => {
          if (result.ok) {
            sendResponse({ ok: true, mode: "background", count: result.count });
            return;
          }
          // Fall back to opening BITS Degree Home if context is missing or auth expired
          if (result.reason === "no_context" || result.reason === "auth_required") {
            await openOrRefreshBitsHome();
            sendResponse({ ok: true, mode: "opened_tab" });
            return;
          }
          sendResponse({ ok: false, error: result.error });
        })
        .catch(() => sendResponse({ ok: false }));
      return true;
    }

    if (message.type === "COURSERA_AUTH_ERROR") {
      mutateStorageState((current) => ({
        nextState: {
          ...current,
          syncState: {
            ...current.syncState,
            isSessionLikelyExpired: true,
          },
        },
        result: undefined,
      }))
        .then(() => sendResponse({ ok: true }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }

    if (message.type === "OPEN_BITS_HOME") {
      openOrRefreshBitsHome()
        .then(() => sendResponse({ ok: true }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }

    if (message.type === "RUN_NOTIFICATION_SWEEP") {
      runNotificationSweep()
        .then(() => sendResponse({ ok: true }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }

    return false;
  });
});
