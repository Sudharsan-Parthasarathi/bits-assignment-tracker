import { z } from "zod";
import { COURSERA_ORIGIN, DUE_SOON_WINDOW_MS } from "./constants";
import type {
  Assignment,
  AssignmentStatus,
  Course,
  LiveEvent,
} from "./types";

const RawAssignmentSchema = z.object({
  dueAtTime: z.string().min(1),
  isOverdue: z.boolean().optional().default(false),
  assignmentName: z.string().min(1),
  courseName: z.string().min(1),
  assignmentType: z.string().optional().default("unknown"),
  grade: z.number().optional(),
  progressState: z.string().optional(),
  isComplete: z.boolean().optional().default(false),
  assignmentUrl: z.string().min(1),
  gradedAtTime: z.string().optional(),
  courseUrl: z.string().optional().default(""),
  isDismissed: z.boolean().optional().default(false),
  courseId: z.string().min(1),
  itemId: z.string().min(1),
  submissionType: z.string().optional(),
});

const RawEventSchema = z.object({
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  eventTitle: z.string().min(1),
  courseName: z.string().min(1),
  eventUrl: z.string().min(1),
  courseUrl: z.string().optional().default(""),
  isDismissed: z.boolean().optional().default(false),
  courseId: z.string().min(1),
  eventId: z.string().min(1),
});

const RawCalendarEnvelopeSchema = z.object({
  calendarItems: z.array(z.unknown()),
});

export function cleanText(value: string): string {
  return value.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

export function toAbsoluteCourseraUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return COURSERA_ORIGIN;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/")) return `${COURSERA_ORIGIN}${trimmed}`;
  return `${COURSERA_ORIGIN}/${trimmed}`;
}

export function isGradedAssignmentType(assignmentType: string): boolean {
  const normalized = assignmentType.trim().toLowerCase();
  if (!normalized) return false;
  if (normalized.includes("ungraded") || normalized.includes("practice")) {
    return false;
  }
  return (
    normalized.includes("graded") ||
    normalized.includes("staff") ||
    normalized.includes("exam") ||
    normalized.includes("proctor") ||
    normalized.includes("assessment")
  );
}

export function isExamAssignment(
  assignmentType: string,
  assignmentName: string,
): boolean {
  const typeLower = assignmentType.toLowerCase();
  if (typeLower.includes("exam") || typeLower.includes("proctor")) {
    return true;
  }
  return /\b(exam|mid-?term|end-?term|comprehensive|proctored)\b/i.test(
    assignmentName,
  );
}

export function deriveAssignmentStatus(
  params: {
    isComplete: boolean;
    isOverdue: boolean;
    progressState?: string;
    deadlineMs: number;
  },
  nowMs: number,
): AssignmentStatus {
  if (params.isComplete) {
    return "completed";
  }

  if (
    params.isOverdue ||
    params.progressState === "PROGRESS_STATE_OVERDUE" ||
    nowMs > params.deadlineMs
  ) {
    return "overdue";
  }

  if (params.deadlineMs - nowMs <= DUE_SOON_WINDOW_MS) {
    return "due_soon";
  }

  return "upcoming";
}

export interface ParsedCalendarResult {
  assignments: Assignment[];
  liveEvents: LiveEvent[];
  courses: Course[];
  rawItemCount: number;
  skippedCount: number;
}

export function parseDegreeHomeCalendar(
  rawPayload: unknown,
  nowMs: number = Date.now(),
): ParsedCalendarResult {
  const envelope = RawCalendarEnvelopeSchema.safeParse(rawPayload);
  if (!envelope.success) {
    throw new Error(
      `Invalid GetDegreeHomeCalendar payload: ${envelope.error.issues[0]?.message ?? "unknown shape"}`,
    );
  }

  const assignments: Assignment[] = [];
  const liveEvents: LiveEvent[] = [];
  const courseMap = new Map<string, Course>();
  let skippedCount = 0;

  const upsertCourse = (courseId: string, courseName: string, courseUrl: string) => {
    if (!courseMap.has(courseId)) {
      courseMap.set(courseId, {
        id: courseId,
        name: cleanText(courseName),
        homeUrl: toAbsoluteCourseraUrl(courseUrl),
        lastSyncedAtMs: nowMs,
      });
    }
  };

  for (const item of envelope.data.calendarItems) {
    if (!item || typeof item !== "object") {
      skippedCount += 1;
      continue;
    }

    const record = item as Record<string, unknown>;

    if ("assignment" in record && record.assignment) {
      const parsed = RawAssignmentSchema.safeParse(record.assignment);
      if (!parsed.success) {
        skippedCount += 1;
        continue;
      }

      const data = parsed.data;
      const deadlineMs = Date.parse(data.dueAtTime);
      if (Number.isNaN(deadlineMs)) {
        skippedCount += 1;
        continue;
      }

      const gradedAtMs = data.gradedAtTime ? Date.parse(data.gradedAtTime) : undefined;
      const status = deriveAssignmentStatus(
        {
          isComplete: data.isComplete,
          isOverdue: data.isOverdue,
          progressState: data.progressState,
          deadlineMs,
        },
        nowMs,
      );

      const courseName = cleanText(data.courseName);
      const courseUrl = toAbsoluteCourseraUrl(data.courseUrl);
      upsertCourse(data.courseId, courseName, courseUrl);

      assignments.push({
        id: `${data.courseId}:${data.itemId}`,
        courseId: data.courseId,
        itemId: data.itemId,
        name: cleanText(data.assignmentName),
        courseName,
        courseUrl,
        url: toAbsoluteCourseraUrl(data.assignmentUrl),
        assignmentType: data.assignmentType,
        submissionType: data.submissionType,
        isGraded: isGradedAssignmentType(data.assignmentType),
        isDismissed: data.isDismissed,
        isComplete: data.isComplete,
        isOverdue: data.isOverdue,
        deadlineMs,
        deadlineHistory: [],
        status,
        progressState: data.progressState,
        grade: data.grade,
        gradedAtMs: gradedAtMs !== undefined && !Number.isNaN(gradedAtMs) ? gradedAtMs : undefined,
        sources: ["network_intercept"],
        lastUpdatedAtMs: nowMs,
      });
      continue;
    }

    if ("event" in record && record.event) {
      const parsed = RawEventSchema.safeParse(record.event);
      if (!parsed.success) {
        skippedCount += 1;
        continue;
      }

      const data = parsed.data;
      const startTimeMs = Date.parse(data.startTime);
      const endTimeMs = Date.parse(data.endTime);
      if (Number.isNaN(startTimeMs) || Number.isNaN(endTimeMs)) {
        skippedCount += 1;
        continue;
      }

      const courseName = cleanText(data.courseName);
      const courseUrl = toAbsoluteCourseraUrl(data.courseUrl);
      upsertCourse(data.courseId, courseName, courseUrl);

      liveEvents.push({
        id: `${data.courseId}:${data.eventId}`,
        eventId: data.eventId,
        courseId: data.courseId,
        courseName,
        title: cleanText(data.eventTitle),
        startTimeMs,
        endTimeMs,
        eventUrl: toAbsoluteCourseraUrl(data.eventUrl),
        courseUrl,
        isDismissed: data.isDismissed,
        lastUpdatedAtMs: nowMs,
      });
      continue;
    }

    skippedCount += 1;
  }

  return {
    assignments,
    liveEvents,
    courses: Array.from(courseMap.values()),
    rawItemCount: envelope.data.calendarItems.length,
    skippedCount,
  };
}
