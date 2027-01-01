export const COURSERA_ORIGIN = "https://www.coursera.org";

export const BITS_HOME_URL =
  "https://www.coursera.org/degrees/bachelor-of-science-computer-science-bits/home";

export const DEGREE_CALENDAR_API_PATH =
  "/api/grpc/degreehome/v1beta1/DegreeHomeCalendarAPI/GetDegreeHomeCalendar";

export const WINDOW_MESSAGE_SOURCE = "bits-assignment-tracker-main-v1";

export const STORAGE_KEY = "bitsTrackerStateV1";
export const PREFS_SYNC_KEY = "bitsTrackerPrefsV1";

export const ALARM_NAMES = {
  NOTIFICATION_SWEEP: "bits-notification-sweep",
  BACKGROUND_SYNC: "bits-background-sync",
  SNOOZE_PREFIX: "bits-snooze:",
} as const;

export const NOTIFICATION_SWEEP_PERIOD_MINUTES = 15;

export const DUE_SOON_WINDOW_MS = 24 * 60 * 60 * 1000;

export const MAX_NOTIFICATION_LEDGER_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export const DEFAULT_PREFERENCES = {
  notificationLeadMinutes: [1440, 720, 60],
  liveEventLeadMinutes: 15,
  notifyOnDeadlineChange: true,
  notifyOnNewAssignment: true,
  notifyOnLiveEvents: true,
  showPracticeQuizzes: false,
  showDismissed: false,
  hiddenCourseIds: [] as string[],
  enableBackgroundSync: true,
  backgroundSyncIntervalHours: 4,
  theme: "system" as "system" | "light" | "dark",
};
