import { describe, expect, it } from "vitest";
import {
  applyNotificationLedgerUpdates,
  computeBadgeSummary,
  computePendingNotifications,
} from "../lib/notifications";
import { createEmptyState, mergeParsedCalendarIntoState } from "../lib/storage";
import { SAMPLE_DEGREE_HOME_CALENDAR_RESPONSE } from "./fixtures";

describe("notifications and badge calculation", () => {
  const SYNC_TIME = Date.parse("2027-01-10T10:00:00Z");

  it("fires only the most urgent crossed threshold and never duplicates after ledger update", () => {
    const merged = mergeParsedCalendarIntoState(
      createEmptyState(),
      SAMPLE_DEGREE_HOME_CALENDAR_RESPONSE,
      SYNC_TIME,
    );

    // 45 minutes before the 2027-01-15T18:29:00Z quiz (crosses 24h, 12h, and 1h simultaneously)
    const almostDue = Date.parse("2027-01-15T17:44:00Z");
    const pending1 = computePendingNotifications(merged.nextState, almostDue);

    expect(pending1).toHaveLength(1);
    expect(pending1[0]?.title).toContain("1 hour");
    expect(pending1[0]?.ledgerKeysToMark).toHaveLength(3);

    const updatedLedger = applyNotificationLedgerUpdates(
      merged.nextState.notificationLedger,
      pending1,
      almostDue,
    );
    const stateAfterFire = {
      ...merged.nextState,
      notificationLedger: updatedLedger,
    };

    // Re-running sweep 5 minutes later should not re-fire
    const pending2 = computePendingNotifications(
      stateAfterFire,
      almostDue + 5 * 60_000,
    );
    expect(pending2).toHaveLength(0);
  });

  it("fires live session reminder 15 minutes before start", () => {
    const merged = mergeParsedCalendarIntoState(
      createEmptyState(),
      SAMPLE_DEGREE_HOME_CALENDAR_RESPONSE,
      SYNC_TIME,
    );

    // 10 minutes before 2027-01-22T14:00:00Z live session
    const beforeLive = Date.parse("2027-01-22T13:50:00Z");
    const pending = computePendingNotifications(merged.nextState, beforeLive);

    expect(pending).toHaveLength(1);
    expect(pending[0]?.title).toContain("Live Session");
    expect(pending[0]?.url).toBe("https://zoom.us/j/00000000000");
  });

  it("computes badge count excluding ungraded practice quizzes by default", () => {
    const merged = mergeParsedCalendarIntoState(
      createEmptyState(),
      SAMPLE_DEGREE_HOME_CALENDAR_RESPONSE,
      SYNC_TIME,
    );

    // At 12h before graded quiz: 1 due_soon graded item (practice overdue is hidden by default)
    const badge = computeBadgeSummary(
      merged.nextState,
      Date.parse("2027-01-15T06:29:00Z"),
    );
    expect(badge.overdueCount).toBe(0);
    expect(badge.dueSoonCount).toBe(1);
    expect(badge.text).toBe("1");
    expect(badge.color).toBe("#D97706");
  });

  it("includes incomplete custom deadlines in notifications and badge counts", () => {
    const state = createEmptyState();
    const dueMs = Date.parse("2027-01-16T10:00:00Z");
    state.customDeadlines["custom:1"] = {
      id: "custom:1",
      title: "Exam Slot Booking",
      courseName: "BITS Pilani",
      category: "exam",
      deadlineMs: dueMs,
      isComplete: false,
      createdAtMs: SYNC_TIME,
    };

    const twoHoursBefore = dueMs - 2 * 60 * 60 * 1000;
    const pending = computePendingNotifications(state, twoHoursBefore);
    expect(pending).toHaveLength(1);
    expect(pending[0]?.message).toContain("Exam Slot Booking");

    const badge = computeBadgeSummary(state, twoHoursBefore);
    expect(badge.dueSoonCount).toBe(1);
    expect(badge.text).toBe("1");
  });
});
