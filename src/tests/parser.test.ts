import { describe, expect, it } from "vitest";
import {
  isExamAssignment,
  isGradedAssignmentType,
  parseDegreeHomeCalendar,
} from "../lib/parser";
import { SAMPLE_DEGREE_HOME_CALENDAR_RESPONSE } from "./fixtures";

describe("parseDegreeHomeCalendar", () => {
  const NOW = Date.parse("2027-01-10T10:00:00Z");

  it("parses assignments, live events, and courses while skipping unknown item types", () => {
    const result = parseDegreeHomeCalendar(
      SAMPLE_DEGREE_HOME_CALENDAR_RESPONSE,
      NOW,
    );

    expect(result.rawItemCount).toBe(5);
    expect(result.skippedCount).toBe(1);
    expect(result.assignments).toHaveLength(3);
    expect(result.liveEvents).toHaveLength(1);
    expect(result.courses).toHaveLength(2);
  });

  it("trims trailing whitespace and NBSP characters and resolves absolute URLs", () => {
    const result = parseDegreeHomeCalendar(
      SAMPLE_DEGREE_HOME_CALENDAR_RESPONSE,
      NOW,
    );

    const upcoming = result.assignments.find((a) => a.itemId === "abc12");
    expect(upcoming?.name).toBe("Graded Quiz for Week 4,5 and 6");
    expect(upcoming?.courseName).toBe("Linear Algebra and Optimization");
    expect(upcoming?.url).toBe(
      "https://www.coursera.org/learn/linear-algebra-and-optimization/team/abc12/graded-quiz-for-week-4-5-and-6",
    );
    expect(upcoming?.isGraded).toBe(true);
    expect(upcoming?.status).toBe("upcoming");

    const practice = result.assignments.find((a) => a.itemId === "4uli4");
    expect(practice?.name).toBe("Practice Quiz: What Is Resistance and Ohm’s Law");
    expect(practice?.isGraded).toBe(false);
    expect(practice?.status).toBe("overdue");

    const completed = result.assignments.find((a) => a.itemId === "2DsUE");
    expect(completed?.status).toBe("completed");
    expect(completed?.grade).toBe(0.9);
  });

  it("marks upcoming incomplete assignments within 24h as due_soon", () => {
    const within12Hours = Date.parse("2027-01-15T06:29:00Z");
    const result = parseDegreeHomeCalendar(
      SAMPLE_DEGREE_HOME_CALENDAR_RESPONSE,
      within12Hours,
    );
    const quiz = result.assignments.find((a) => a.itemId === "abc12");
    expect(quiz?.status).toBe("due_soon");
  });

  it("throws a clear error on malformed root payloads", () => {
    expect(() => parseDegreeHomeCalendar({ wrong: true }, NOW)).toThrow(
      /Invalid GetDegreeHomeCalendar payload/,
    );
  });

  it("allows only graded, staff-graded, and exam assignment types by default", () => {
    expect(isGradedAssignmentType("staffGraded")).toBe(true);
    expect(isGradedAssignmentType("gradedAssignment")).toBe(true);
    expect(isGradedAssignmentType("gradedQuiz")).toBe(true);
    expect(isGradedAssignmentType("exam")).toBe(true);
    expect(isGradedAssignmentType("proctoredExam")).toBe(true);

    expect(isGradedAssignmentType("ungradedAssignment")).toBe(false);
    expect(isGradedAssignmentType("practiceQuiz")).toBe(false);
    expect(isGradedAssignmentType("reading")).toBe(false);
    expect(isGradedAssignmentType("discussion")).toBe(false);
    expect(isGradedAssignmentType("unknown")).toBe(false);
  });

  it("identifies exams and mid-terms for visual highlighting", () => {
    expect(isExamAssignment("staffGraded", "Mid-Term Auto-Graded Quiz")).toBe(
      true,
    );
    expect(isExamAssignment("proctoredExam", "Final Assessment")).toBe(true);
    expect(
      isExamAssignment("staffGraded", "Graded Quiz for Week 4,5 and 6"),
    ).toBe(false);
  });
});
