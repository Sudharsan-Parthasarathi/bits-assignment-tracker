import React, { useEffect, useState } from "react";
import {
  Bell,
  BookOpen,
  Calendar,
  Download,
  EyeOff,
  FileSpreadsheet,
  Palette,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { exportStateToCsv, exportStateToIcs } from "../../lib/export";
import {
  buildAnonymizedDiagnostics,
  clearAllTrackerData,
  createEmptyState,
  getStorageState,
  updatePreferences,
} from "../../lib/storage";
import { applyThemeToDocument } from "../../lib/theme";
import type { ExtensionStorageSchema, ThemePreference } from "../../lib/types";

const LEAD_TIME_OPTIONS = [
  { minutes: 2880, label: "48 hours before" },
  { minutes: 1440, label: "24 hours before" },
  { minutes: 720, label: "12 hours before" },
  { minutes: 360, label: "6 hours before" },
  { minutes: 60, label: "1 hour before" },
  { minutes: 30, label: "30 minutes before" },
];

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function OptionsApp() {
  const [state, setState] = useState<ExtensionStorageSchema>(() =>
    createEmptyState(),
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    getStorageState().then((loaded) => {
      setState(loaded);
      applyThemeToDocument(loaded.preferences.theme);
    });
  }, []);

  const flashSaved = (msg = "Settings saved") => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 2000);
  };

  const toggleLeadTime = async (minutes: number) => {
    const current = state.preferences.notificationLeadMinutes;
    const nextLeads = current.includes(minutes)
      ? current.filter((m) => m !== minutes)
      : [...current, minutes].sort((a, b) => b - a);

    const updated = await updatePreferences({
      notificationLeadMinutes: nextLeads,
    });
    setState(updated);
    flashSaved();
  };

  const toggleBoolPref = async (
    key:
      | "notifyOnDeadlineChange"
      | "notifyOnNewAssignment"
      | "notifyOnLiveEvents"
      | "showPracticeQuizzes"
      | "showDismissed"
      | "enableBackgroundSync",
  ) => {
    const updated = await updatePreferences({
      [key]: !state.preferences[key],
    });
    setState(updated);
    flashSaved();
  };

  const setSyncIntervalHours = async (hours: number) => {
    const updated = await updatePreferences({
      backgroundSyncIntervalHours: hours,
    });
    setState(updated);
    flashSaved();
  };

  const setTheme = async (theme: ThemePreference) => {
    const updated = await updatePreferences({ theme });
    setState(updated);
    applyThemeToDocument(theme);
    flashSaved();
  };

  const toggleHiddenCourse = async (courseId: string) => {
    const hidden = state.preferences.hiddenCourseIds;
    const nextHidden = hidden.includes(courseId)
      ? hidden.filter((id) => id !== courseId)
      : [...hidden, courseId];

    const updated = await updatePreferences({ hiddenCourseIds: nextHidden });
    setState(updated);
    flashSaved();
  };

  const handleClearData = async () => {
    if (
      !window.confirm(
        "Clear all cached Coursera assignments, courses, and live sessions? Your custom deadlines and preferences will be kept.",
      )
    ) {
      return;
    }
    const next = await clearAllTrackerData();
    setState(next);
    flashSaved("Cached Coursera data cleared");
  };

  const courses = Object.values(state.courses).sort((a, b) =>
    a.name.localeCompare(b.name),
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto max-w-2xl px-6 py-8">
        <header className="flex items-center justify-between border-b border-slate-200 pb-5 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                BITS Assignment Tracker Settings
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Preferences sync automatically across your signed-in Chrome
                devices.
              </p>
            </div>
          </div>

          {savedNotice && (
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              {savedNotice}
            </span>
          )}
        </header>

        <div className="mt-6 space-y-6">
          {/* Appearance */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Palette className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Appearance
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {(["system", "light", "dark"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTheme(mode)}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium capitalize transition ${
                    state.preferences.theme === mode
                      ? "border-indigo-400 bg-indigo-50 text-indigo-700 dark:border-indigo-600 dark:bg-indigo-950 dark:text-indigo-300"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </section>

          {/* Background Auto-Sync */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <RefreshCw className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                Background Auto-Sync
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  state.syncState.degreeContext
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                }`}
              >
                {state.syncState.degreeContext
                  ? "Ready"
                  : "Visit BITS Home once to enable"}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Silently refreshes assignments, grades, and live sessions while
              Chrome is open using your existing Coursera session.
            </p>

            <div className="mt-4 space-y-3 text-xs">
              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-slate-700 dark:text-slate-300">
                  Enable automatic background sync
                </span>
                <input
                  type="checkbox"
                  checked={state.preferences.enableBackgroundSync}
                  onChange={() => toggleBoolPref("enableBackgroundSync")}
                  className="h-4 w-4 accent-indigo-600"
                />
              </label>

              {state.preferences.enableBackgroundSync && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-700 dark:text-slate-300">
                    Sync frequency
                  </span>
                  <select
                    value={state.preferences.backgroundSyncIntervalHours}
                    onChange={(e) => setSyncIntervalHours(Number(e.target.value))}
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value={2}>Every 2 hours</option>
                    <option value={4}>Every 4 hours (Recommended)</option>
                    <option value={6}>Every 6 hours</option>
                    <option value={12}>Every 12 hours</option>
                  </select>
                </div>
              )}
            </div>
          </section>

          {/* Notifications */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Bell className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Deadline Notifications
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Notifications include Open and Snooze (1h) quick actions.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {LEAD_TIME_OPTIONS.map((opt) => {
                const checked = state.preferences.notificationLeadMinutes.includes(
                  opt.minutes,
                );
                return (
                  <label
                    key={opt.minutes}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                      checked
                        ? "border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleLeadTime(opt.minutes)}
                      className="accent-indigo-600"
                    />
                    {opt.label}
                  </label>
                );
              })}
            </div>

            <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-xs dark:border-slate-800">
              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-slate-700 dark:text-slate-300">
                  Alert when an assignment deadline changes
                </span>
                <input
                  type="checkbox"
                  checked={state.preferences.notifyOnDeadlineChange}
                  onChange={() => toggleBoolPref("notifyOnDeadlineChange")}
                  className="h-4 w-4 accent-indigo-600"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-slate-700 dark:text-slate-300">
                  Alert when new assignments are released
                </span>
                <input
                  type="checkbox"
                  checked={state.preferences.notifyOnNewAssignment}
                  onChange={() => toggleBoolPref("notifyOnNewAssignment")}
                  className="h-4 w-4 accent-indigo-600"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-slate-700 dark:text-slate-300">
                  Remind 15 minutes before Live Sessions
                </span>
                <input
                  type="checkbox"
                  checked={state.preferences.notifyOnLiveEvents}
                  onChange={() => toggleBoolPref("notifyOnLiveEvents")}
                  className="h-4 w-4 accent-indigo-600"
                />
              </label>
            </div>
          </section>

          {/* Display Preferences & Courses */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <EyeOff className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Display & Course Visibility
            </div>

            <div className="mt-3 space-y-2.5 text-xs">
              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-slate-700 dark:text-slate-300">
                  Show ungraded practice quizzes by default
                </span>
                <input
                  type="checkbox"
                  checked={state.preferences.showPracticeQuizzes}
                  onChange={() => toggleBoolPref("showPracticeQuizzes")}
                  className="h-4 w-4 accent-indigo-600"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-slate-700 dark:text-slate-300">
                  Show items dismissed on Coursera
                </span>
                <input
                  type="checkbox"
                  checked={state.preferences.showDismissed}
                  onChange={() => toggleBoolPref("showDismissed")}
                  className="h-4 w-4 accent-indigo-600"
                />
              </label>
            </div>

            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Tracked BITS Courses ({courses.length})
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Uncheck completed or orientation courses to hide them from your
                dashboard and badge count.
              </p>
              {courses.length === 0 ? (
                <p className="mt-3 text-xs italic text-slate-400">
                  No courses synced yet. Visit your BITS Degree Home page on
                  Coursera.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {courses.map((course) => {
                    const isVisible =
                      !state.preferences.hiddenCourseIds.includes(course.id);
                    return (
                      <label
                        key={course.id}
                        className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/60"
                      >
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {course.name}
                        </span>
                        <input
                          type="checkbox"
                          checked={isVisible}
                          onChange={() => toggleHiddenCourse(course.id)}
                          className="h-4 w-4 accent-indigo-600"
                        />
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Export, Privacy & Maintenance */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Export, Privacy & Local Data
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              All assignment data stays 100% local in your browser. Export your
              deadlines anytime for Notion, Excel, or Apple/Google Calendar.
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerDownload(
                    exportStateToCsv(state),
                    "bits-deadlines.csv",
                    "text/csv;charset=utf-8",
                  );
                  flashSaved("Exported CSV");
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerDownload(
                    exportStateToIcs(state),
                    "bits-deadlines.ics",
                    "text/calendar;charset=utf-8",
                  );
                  flashSaved("Exported .ics Calendar");
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Calendar className="h-3.5 w-3.5" />
                Export .ics
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerDownload(
                    buildAnonymizedDiagnostics(state),
                    "bits-tracker-diagnostics.json",
                    "application/json",
                  );
                  flashSaved("Exported anonymized diagnostics");
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                Debug JSON
              </button>
              <button
                type="button"
                onClick={handleClearData}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Coursera Cache
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
