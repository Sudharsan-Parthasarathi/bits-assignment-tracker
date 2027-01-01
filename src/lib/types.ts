export type AssignmentStatus =
  | "upcoming"
  | "due_soon"
  | "overdue"
  | "completed";

export type DataSource = "network_intercept";

export interface DeadlineChange {
  previousDeadlineMs: number;
  newDeadlineMs: number;
  detectedAtMs: number;
}

export interface Assignment {
  id: string;
  courseId: string;
  itemId: string;
  name: string;
  courseName: string;
  courseUrl: string;
  url: string;
  assignmentType: string;
  submissionType?: string;
  isGraded: boolean;
  isDismissed: boolean;
  isComplete: boolean;
  isOverdue: boolean;
  deadlineMs: number;
  deadlineHistory: DeadlineChange[];
  status: AssignmentStatus;
  progressState?: string;
  grade?: number;
  gradedAtMs?: number;
  sources: DataSource[];
  lastUpdatedAtMs: number;
}

export interface LiveEvent {
  id: string;
  eventId: string;
  courseId: string;
  courseName: string;
  title: string;
  startTimeMs: number;
  endTimeMs: number;
  eventUrl: string;
  courseUrl: string;
  isDismissed: boolean;
  lastUpdatedAtMs: number;
}

export interface Course {
  id: string;
  name: string;
  homeUrl: string;
  lastSyncedAtMs: number;
}

export type ThemePreference = "system" | "light" | "dark";

export type CustomDeadlineCategory = "exam" | "assignment" | "milestone";

export interface CustomDeadline {
  id: string;
  title: string;
  courseName: string;
  category: CustomDeadlineCategory;
  deadlineMs: number;
  url?: string;
  isComplete: boolean;
  createdAtMs: number;
}

export interface NotificationLedgerEntry {
  key: string;
  sentAtMs: number;
  url: string;
  title?: string;
  message?: string;
}

export interface DegreeRequestContext {
  userId: number;
  degreeId: string;
}

export interface UserPreferences {
  notificationLeadMinutes: number[];
  liveEventLeadMinutes: number;
  notifyOnDeadlineChange: boolean;
  notifyOnNewAssignment: boolean;
  notifyOnLiveEvents: boolean;
  showPracticeQuizzes: boolean;
  showDismissed: boolean;
  hiddenCourseIds: string[];
  enableBackgroundSync: boolean;
  backgroundSyncIntervalHours: number;
  theme: ThemePreference;
}

export interface SyncState {
  lastPassiveSyncMs?: number;
  lastBackgroundSyncMs?: number;
  lastBackgroundError?: string;
  degreeContext?: DegreeRequestContext;
  lastItemCount?: number;
  lastSkippedCount?: number;
  lastParseError?: string;
  isSessionLikelyExpired: boolean;
}

export interface ExtensionStorageSchema {
  schemaVersion: 1;
  courses: Record<string, Course>;
  assignments: Record<string, Assignment>;
  liveEvents: Record<string, LiveEvent>;
  customDeadlines: Record<string, CustomDeadline>;
  notificationLedger: Record<string, NotificationLedgerEntry>;
  syncState: SyncState;
  preferences: UserPreferences;
}

export type RuntimeMessage =
  | {
      type: "DEGREE_CALENDAR_CAPTURED";
      payload: unknown;
      capturedAtMs: number;
      pageUrl: string;
      degreeContext?: DegreeRequestContext;
    }
  | {
      type: "COURSERA_AUTH_ERROR";
      status: number;
      capturedAtMs: number;
    }
  | {
      type: "OPEN_BITS_HOME";
    }
  | {
      type: "SYNC_NOW";
    }
  | {
      type: "RUN_NOTIFICATION_SWEEP";
    };
