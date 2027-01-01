import { describe, expect, it } from "vitest";
import { exportStateToCsv, exportStateToIcs } from "../lib/export";
import { createEmptyState, mergeParsedCalendarIntoState } from "../lib/storage";
import { SAMPLE_DEGREE_HOME_CALENDAR_RESPONSE } from "./fixtures";

describe("export utilities", () => {
  const NOW = Date.parse("2027-01-10T10:00:00Z");

  it("exports graded assignments, custom deadlines, and live sessions to CSV", () => {
    const merged = mergeParsedCalendarIntoState(
      createEmptyState(),
      SAMPLE_DEGREE_HOME_CALENDAR_RESPONSE,
      NOW,
    );

    merged.nextState.customDeadlines["custom:exam-1"] = {
      id: "custom:exam-1",
      title: "Term-End Exam: Basic Electronics",
      courseName: "Basic Electronics",
      category: "exam",
      deadlineMs: Date.parse("2027-02-01T09:00:00Z"),
      isComplete: false,
      createdAtMs: NOW,
    };

    const csv = exportStateToCsv(merged.nextState);
    expect(csv).toContain("Graded Assignment");
    expect(csv).toContain("Graded Quiz for Week 4,5 and 6");
    expect(csv).toContain("Term-End Exam: Basic Electronics");
    expect(csv).toContain("Live Session");
    // Practice quiz is hidden by default and should not appear in default export
    expect(csv).not.toContain("Ohm’s Law");
  });

  it("exports incomplete deadlines and upcoming live sessions to valid RFC 5545 .ics", () => {
    const merged = mergeParsedCalendarIntoState(
      createEmptyState(),
      SAMPLE_DEGREE_HOME_CALENDAR_RESPONSE,
      NOW,
    );

    const ics = exportStateToIcs(merged.nextState, NOW);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("END:VCALENDAR");
    expect(ics).toContain("SUMMARY:[Linear Algebra and Optimization] Graded Quiz for Week 4\\,5 and 6");
    expect(ics).toContain("SUMMARY:[Live] Basic Electronics: Week 8 - Live Session");
    // Already completed quiz should not clutter upcoming .ics export
    expect(ics).not.toContain("Graded Quiz for Week 1\\,2 and 3");
  });
});
