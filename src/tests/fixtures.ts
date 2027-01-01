/**
 * Anonymized GetDegreeHomeCalendar fixtures matching the verified Coursera gRPC-JSON schema.
 */
export const SAMPLE_DEGREE_HOME_CALENDAR_RESPONSE = {
  calendarItems: [
    {
      assignment: {
        dueAtTime: "2027-01-15T18:29:00Z",
        isOverdue: false,
        assignmentName: "Graded Quiz for Week 4,5 and 6 ",
        courseName: "Linear Algebra and Optimization ",
        assignmentType: "staffGraded",
        isComplete: false,
        assignmentUrl:
          "/learn/linear-algebra-and-optimization/team/abc12/graded-quiz-for-week-4-5-and-6",
        courseUrl: "/learn/linear-algebra-and-optimization/home/welcome",
        isDismissed: false,
        courseId: "course-lao-1",
        itemId: "abc12",
        submissionType: "SUBMISSION_TYPE_INDIVIDUAL",
      },
    },
    {
      assignment: {
        dueAtTime: "2026-12-25T18:29:00Z",
        isOverdue: false,
        assignmentName: "Graded Quiz for Week 1,2 and 3",
        courseName: "Basic Electronics",
        assignmentType: "staffGraded",
        grade: 0.9,
        progressState: "PROGRESS_STATE_PASSED",
        isComplete: true,
        assignmentUrl:
          "/learn/basic-electronics/team/2DsUE/graded-quiz-for-week-1-2-and-3",
        gradedAtTime: "2026-12-25T15:37:47Z",
        courseUrl: "/learn/basic-electronics/home/welcome",
        isDismissed: false,
        courseId: "course-be-2",
        itemId: "2DsUE",
        submissionType: "SUBMISSION_TYPE_INDIVIDUAL",
      },
    },
    {
      assignment: {
        dueAtTime: "2026-11-30T18:35:00Z",
        isOverdue: true,
        assignmentName: "Practice Quiz: What Is Resistance and Ohm’s Law\u00a0",
        courseName: "Basic Electronics",
        assignmentType: "ungradedAssignment",
        progressState: "PROGRESS_STATE_OVERDUE",
        isComplete: false,
        assignmentUrl:
          "/learn/basic-electronics/ungradedAssignment/4uli4/practice-quiz-ohms-law",
        courseUrl: "/learn/basic-electronics/home/welcome",
        isDismissed: false,
        courseId: "course-be-2",
        itemId: "4uli4",
        submissionType: "SUBMISSION_TYPE_INDIVIDUAL",
      },
    },
    {
      event: {
        startTime: "2027-01-22T14:00:00Z",
        endTime: "2027-01-22T15:00:00Z",
        eventTitle: "Basic Electronics: Week 8 - Live Session",
        courseName: "Basic Electronics",
        eventUrl: "https://zoom.us/j/00000000000",
        courseUrl: "/learn/basic-electronics/home/welcome",
        isDismissed: false,
        courseId: "course-be-2",
        eventId: "evt-be-8",
      },
    },
    {
      unknownFutureType: { foo: "bar" },
    },
  ],
};
