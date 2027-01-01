import { describe, expect, it } from "vitest";
import { createEmptyState, mergeParsedCalendarIntoState } from "../lib/storage";
import { SAMPLE_DEGREE_HOME_CALENDAR_RESPONSE } from "./fixtures";

describe("mergeParsedCalendarIntoState", () => {
  const T1 = Date.parse("2027-01-10T10:00:00Z");
  const T2 = Date.parse("2027-01-11T10:00:00Z");

  it("does not emit newAssignment alerts on the very first sync", () => {
    const initial = createEmptyState();
    const first = mergeParsedCalendarIntoState(
      initial,
      SAMPLE_DEGREE_HOME_CALENDAR_RESPONSE,
      T1,
    );

    expect(first.newAssignments).toHaveLength(0);
    expect(first.deadlineShifts).toHaveLength(0);
    expect(first.nextState.syncState.lastPassiveSyncMs).toBe(T1);
  });

  it("detects deadline shifts and newly released assignments on subsequent syncs", () => {
    const first = mergeParsedCalendarIntoState(
      createEmptyState(),
      SAMPLE_DEGREE_HOME_CALENDAR_RESPONSE,
      T1,
    );

    const updatedPayload = structuredClone(SAMPLE_DEGREE_HOME_CALENDAR_RESPONSE);
    // Move the upcoming Linear Algebra quiz deadline back by 2 days
    const firstItem = updatedPayload.calendarItems[0] as {
      assignment: { dueAtTime: string };
    };
    firstItem.assignment.dueAtTime = "2027-01-17T18:29:00Z";

    // Add a newly released assignment
    updatedPayload.calendarItems.push({
      assignment: {
        dueAtTime: "2027-01-25T18:29:00Z",
        isOverdue: false,
        assignmentName: "Graded Quiz for Week 7",
        courseName: "Basic Electronics",
        assignmentType: "staffGraded",
        isComplete: false,
        assignmentUrl: "/learn/basic-electronics/team/new99/graded-quiz-7",
        courseUrl: "/learn/basic-electronics/home/welcome",
        isDismissed: false,
        courseId: "course-be-2",
        itemId: "new99",
        submissionType: "SUBMISSION_TYPE_INDIVIDUAL",
      },
    } as never);

    const second = mergeParsedCalendarIntoState(
      first.nextState,
      updatedPayload,
      T2,
    );

    expect(second.deadlineShifts).toHaveLength(1);
    expect(second.deadlineShifts[0]?.assignment.itemId).toBe("abc12");
    expect(
      second.nextState.assignments["course-lao-1:abc12"]?.deadlineHistory,
    ).toHaveLength(1);

    expect(second.newAssignments).toHaveLength(1);
    expect(second.newAssignments[0]?.itemId).toBe("new99");
  });
});
