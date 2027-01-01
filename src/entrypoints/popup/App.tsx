import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  FolderKanban,
  ListFilter,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Sun,
  Trash2,
  Video,
  X,
  Zap,
} from "lucide-react";
import { STORAGE_KEY } from "../../lib/constants";
import {
  formatDeadlineDateTime,
  formatGradePercent,
  formatRelativeCountdown,
  formatSyncAge,
  formatTimeRange,
} from "../../lib/format";
import { isAssignmentVisible } from "../../lib/notifications";
import { deriveAssignmentStatus, isExamAssignment } from "../../lib/parser";
import {
  addCustomDeadline,
  createEmptyState,
  deleteCustomDeadline,
  getStorageState,
  toggleCustomDeadlineComplete,
  updatePreferences,
} from "../../lib/storage";
import {
  applyThemeToDocument,
  getCourseDotClass,
  getLocalDayKey,
  getNext7Days,
} from "../../lib/theme";
import type {
  Assignment,
  AssignmentStatus,
  CustomDeadline,
  CustomDeadlineCategory,
  ExtensionStorageSchema,
  LiveEvent,
} from "../../lib/types";

type ActiveTab = "assignments" | "live" | "courses";
type StatusFilter = "all" | "retry" | AssignmentStatus;
type GroupMode = "deadline" | "course";

interface UnifiedDeadlineItem {
  kind: "coursera" | "custom";
  id: string;
  title: string;
  courseId: string;
  courseName: string;
  deadlineMs: number;
  status: AssignmentStatus;
  isComplete: boolean;
  isGraded: boolean;
  isExam: boolean;
  needsRetry: boolean;
  grade?: number;
  hasRescheduled: boolean;
  url?: string;
  customCategory?: CustomDeadlineCategory;
  rawAssignment?: Assignment;
  rawCustom?: CustomDeadline;
}

const STATUS_META: Record<
  AssignmentStatus,
  { label: string; badgeClass: string; barClass: string }
> = {
  overdue: {
    label: "Overdue",
    badgeClass:
      "bg-red-100 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-900",
    barClass: "bg-red-500",
  },
  due_soon: {
    label: "Due Soon",
    badgeClass:
      "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900",
    barClass: "bg-amber-500",
  },
  upcoming: {
    label: "Upcoming",
    badgeClass:
      "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-900",
    barClass: "bg-blue-500",
  },
  completed: {
    label: "Completed",
    badgeClass:
      "bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900",
    barClass: "bg-emerald-500",
  },
};

export default function App() {
  const [state, setState] = useState<ExtensionStorageSchema>(() =>
    createEmptyState(),
  );
  const [loaded, setLoaded] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>("assignments");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [groupMode, setGroupMode] = useState<GroupMode>("deadline");
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [collapsedCourses, setCollapsedCourses] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState("");
  const [showPastEvents, setShowPastEvents] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    getStorageState().then((initial) => {
      if (active) {
        setState(initial);
        setIsDark(applyThemeToDocument(initial.preferences.theme));
        setLoaded(true);
      }
    });

    const onChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area === "local" && changes[STORAGE_KEY]) {
        getStorageState().then((updated) => {
          if (active) {
            setState(updated);
            setIsDark(applyThemeToDocument(updated.preferences.theme));
          }
        });
      }
    };

    chrome.storage.onChanged.addListener(onChanged);
    const ticker = setInterval(() => setNowMs(Date.now()), 60_000);

    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(onChanged);
      clearInterval(ticker);
    };
  }, []);

  // Keyboard shortcuts: "/" focuses search, "Escape" clears modal/filters
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA" && !showAddModal) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape") {
        if (showAddModal) {
          setShowAddModal(false);
        } else if (searchQuery || statusFilter !== "all" || selectedDayKey) {
          setSearchQuery("");
          setStatusFilter("all");
          setSelectedDayKey(null);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showAddModal, searchQuery, statusFilter, selectedDayKey]);

  const flashToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2500);
  };

  const visibleCourseraAssignments = useMemo(() => {
    return Object.values(state.assignments)
      .filter((a) => isAssignmentVisible(a, state.preferences))
      .map((a) => ({
        ...a,
        status: deriveAssignmentStatus(
          {
            isComplete: a.isComplete,
            isOverdue: a.isOverdue,
            progressState: a.progressState,
            deadlineMs: a.deadlineMs,
          },
          nowMs,
        ),
      }));
  }, [state.assignments, state.preferences, nowMs]);

  const unifiedDeadlines = useMemo<UnifiedDeadlineItem[]>(() => {
    const fromCoursera: UnifiedDeadlineItem[] = visibleCourseraAssignments.map(
      (a) => ({
        kind: "coursera",
        id: a.id,
        title: a.name,
        courseId: a.courseId,
        courseName: a.courseName,
        deadlineMs: a.deadlineMs,
        status: a.status,
        isComplete: a.isComplete,
        isGraded: a.isGraded,
        isExam: isExamAssignment(a.assignmentType, a.name),
        needsRetry: a.progressState === "PROGRESS_STATE_FAILED",
        grade: a.grade,
        hasRescheduled: a.deadlineHistory.length > 0,
        url: a.url,
        rawAssignment: a,
      }),
    );

    const fromCustom: UnifiedDeadlineItem[] = Object.values(
      state.customDeadlines,
    ).map((c) => ({
      kind: "custom",
      id: c.id,
      title: c.title,
      courseId: `custom:${c.courseName}`,
      courseName: c.courseName,
      deadlineMs: c.deadlineMs,
      status: deriveAssignmentStatus(
        { isComplete: c.isComplete, isOverdue: false, deadlineMs: c.deadlineMs },
        nowMs,
      ),
      isComplete: c.isComplete,
      isGraded: true,
      isExam: c.category === "exam",
      needsRetry: false,
      hasRescheduled: false,
      url: c.url,
      customCategory: c.category,
      rawCustom: c,
    }));

    return [...fromCoursera, ...fromCustom];
  }, [visibleCourseraAssignments, state.customDeadlines, nowMs]);

  const counts = useMemo(() => {
    const summary = {
      overdue: 0,
      due_soon: 0,
      upcoming: 0,
      completed: 0,
      retry: 0,
    };
    for (const item of unifiedDeadlines) {
      summary[item.status] += 1;
      if (item.needsRetry) summary.retry += 1;
    }
    return summary;
  }, [unifiedDeadlines]);

  // Next 7-day workload dots
  const next7Days = useMemo(() => getNext7Days(nowMs), [nowMs]);
  const workloadByDay = useMemo(() => {
    const map = new Map<
      string,
      { hasOverdue: boolean; deadlineCount: number; liveCount: number }
    >();
    for (const d of next7Days) {
      map.set(d.key, { hasOverdue: false, deadlineCount: 0, liveCount: 0 });
    }
    for (const item of unifiedDeadlines) {
      if (item.isComplete) continue;
      const key = getLocalDayKey(item.deadlineMs);
      const bucket = map.get(key);
      if (bucket) {
        bucket.deadlineCount += 1;
        if (item.status === "overdue") bucket.hasOverdue = true;
      }
    }
    for (const ev of Object.values(state.liveEvents)) {
      if (!state.preferences.showDismissed && ev.isDismissed) continue;
      if (state.preferences.hiddenCourseIds.includes(ev.courseId)) continue;
      const key = getLocalDayKey(ev.startTimeMs);
      const bucket = map.get(key);
      if (bucket) {
        bucket.liveCount += 1;
      }
    }
    return map;
  }, [next7Days, unifiedDeadlines, state.liveEvents, state.preferences]);

  // "Up Next" hero item: live session starting within 1h (or live now), else nearest incomplete deadline
  const upNext = useMemo(() => {
    const imminentLive = Object.values(state.liveEvents)
      .filter(
        (e) =>
          (state.preferences.showDismissed || !e.isDismissed) &&
          !state.preferences.hiddenCourseIds.includes(e.courseId) &&
          e.endTimeMs >= nowMs &&
          e.startTimeMs - nowMs <= 60 * 60_000,
      )
      .sort((a, b) => a.startTimeMs - b.startTimeMs)[0];

    if (imminentLive) {
      return {
        kind: "live" as const,
        title: imminentLive.title,
        courseName: imminentLive.courseName,
        targetMs: imminentLive.startTimeMs,
        isLiveNow: nowMs >= imminentLive.startTimeMs,
        url: imminentLive.eventUrl,
      };
    }

    const nextDeadline = unifiedDeadlines
      .filter((i) => !i.isComplete)
      .sort((a, b) => a.deadlineMs - b.deadlineMs)[0];

    if (!nextDeadline) return null;

    return {
      kind: "deadline" as const,
      title: nextDeadline.title,
      courseName: nextDeadline.courseName,
      targetMs: nextDeadline.deadlineMs,
      status: nextDeadline.status,
      url: nextDeadline.url,
    };
  }, [unifiedDeadlines, state.liveEvents, state.preferences, nowMs]);

  const filteredDeadlines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedDeadlines
      .filter((item) => {
        if (statusFilter === "retry") return item.needsRetry;
        if (statusFilter === "all") return true;
        return item.status === statusFilter;
      })
      .filter((item) =>
        selectedDayKey
          ? getLocalDayKey(item.deadlineMs) === selectedDayKey
          : true,
      )
      .filter((item) =>
        q
          ? item.title.toLowerCase().includes(q) ||
            item.courseName.toLowerCase().includes(q)
          : true,
      )
      .sort((a, b) => {
        if (statusFilter === "all") {
          // Surface incomplete and needs-retry items above passed completed items
          const aActive = !a.isComplete || a.needsRetry;
          const bActive = !b.isComplete || b.needsRetry;
          if (aActive !== bActive) return aActive ? -1 : 1;
        }
        if (a.isComplete && b.isComplete && !a.needsRetry && !b.needsRetry) {
          return b.deadlineMs - a.deadlineMs;
        }
        return a.deadlineMs - b.deadlineMs;
      });
  }, [unifiedDeadlines, statusFilter, selectedDayKey, searchQuery]);

  const groupedByCourse = useMemo(() => {
    const map = new Map<
      string,
      {
        courseName: string;
        items: UnifiedDeadlineItem[];
        overdueCount: number;
        activeCount: number;
      }
    >();
    for (const item of filteredDeadlines) {
      const existing = map.get(item.courseId);
      if (existing) {
        existing.items.push(item);
        if (item.status === "overdue") existing.overdueCount += 1;
        if (!item.isComplete) existing.activeCount += 1;
      } else {
        map.set(item.courseId, {
          courseName: item.courseName,
          items: [item],
          overdueCount: item.status === "overdue" ? 1 : 0,
          activeCount: item.isComplete ? 0 : 1,
        });
      }
    }
    return Array.from(map.entries()).sort((a, b) =>
      a[1].courseName.localeCompare(b[1].courseName),
    );
  }, [filteredDeadlines]);

  // Per-course graded progress & average score
  const courseStats = useMemo(() => {
    const map = new Map<
      string,
      {
        courseId: string;
        courseName: string;
        courseUrl: string;
        totalGraded: number;
        completedGraded: number;
        overdueGraded: number;
        retryCount: number;
        gradeSum: number;
        gradeCount: number;
      }
    >();

    for (const a of Object.values(state.assignments)) {
      if (!a.isGraded) continue;
      if (state.preferences.hiddenCourseIds.includes(a.courseId)) continue;
      if (!state.preferences.showDismissed && a.isDismissed) continue;

      const status = deriveAssignmentStatus(
        {
          isComplete: a.isComplete,
          isOverdue: a.isOverdue,
          progressState: a.progressState,
          deadlineMs: a.deadlineMs,
        },
        nowMs,
      );

      let entry = map.get(a.courseId);
      if (!entry) {
        entry = {
          courseId: a.courseId,
          courseName: a.courseName,
          courseUrl: a.courseUrl,
          totalGraded: 0,
          completedGraded: 0,
          overdueGraded: 0,
          retryCount: 0,
          gradeSum: 0,
          gradeCount: 0,
        };
        map.set(a.courseId, entry);
      }

      entry.totalGraded += 1;
      if (a.isComplete && a.progressState !== "PROGRESS_STATE_FAILED") {
        entry.completedGraded += 1;
      }
      if (status === "overdue") entry.overdueGraded += 1;
      if (a.progressState === "PROGRESS_STATE_FAILED") entry.retryCount += 1;
      if (a.grade !== undefined) {
        entry.gradeSum += a.grade;
        entry.gradeCount += 1;
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      a.courseName.localeCompare(b.courseName),
    );
  }, [state.assignments, state.preferences, nowMs]);

  const visibleEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return Object.values(state.liveEvents)
      .filter((e) => (state.preferences.showDismissed ? true : !e.isDismissed))
      .filter((e) => !state.preferences.hiddenCourseIds.includes(e.courseId))
      .filter((e) => (showPastEvents ? true : e.endTimeMs >= nowMs))
      .filter((e) =>
        selectedDayKey ? getLocalDayKey(e.startTimeMs) === selectedDayKey : true,
      )
      .filter((e) =>
        q
          ? e.title.toLowerCase().includes(q) ||
            e.courseName.toLowerCase().includes(q)
          : true,
      )
      .sort((a, b) => a.startTimeMs - b.startTimeMs);
  }, [
    state.liveEvents,
    state.preferences,
    showPastEvents,
    selectedDayKey,
    searchQuery,
    nowMs,
  ]);

  const upcomingEventsCount = useMemo(() => {
    return Object.values(state.liveEvents).filter(
      (e) =>
        (state.preferences.showDismissed || !e.isDismissed) &&
        !state.preferences.hiddenCourseIds.includes(e.courseId) &&
        e.endTimeMs >= nowMs,
    ).length;
  }, [state.liveEvents, state.preferences, nowMs]);

  const handleOpenBitsHome = () => {
    chrome.runtime.sendMessage({ type: "OPEN_BITS_HOME" }).catch(() => undefined);
  };

  const handleSyncNow = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    try {
      const res = (await chrome.runtime.sendMessage({ type: "SYNC_NOW" })) as
        | { ok?: boolean; mode?: string; count?: number; error?: string }
        | undefined;
      if (res?.ok && res.mode === "background") {
        flashToast(`Synced • ${res.count ?? 0} items`);
      } else if (res?.ok && res.mode === "opened_tab") {
        flashToast("Opened BITS Home to refresh");
      } else if (res?.error) {
        flashToast(`Sync issue: ${res.error}`);
      }
    } catch {
      flashToast("Could not reach background worker");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleToggleTheme = async () => {
    const nextTheme = isDark ? "light" : "dark";
    const updated = await updatePreferences({ theme: nextTheme });
    setState(updated);
    setIsDark(applyThemeToDocument(nextTheme));
  };

  const handleOpenUrl = (url?: string) => {
    if (!url) return;
    chrome.tabs.create({ url }).catch(() => undefined);
  };

  const handleTogglePractice = async () => {
    const next = await updatePreferences({
      showPracticeQuizzes: !state.preferences.showPracticeQuizzes,
    });
    setState(next);
  };

  const handleToggleCustomComplete = async (id: string) => {
    const next = await toggleCustomDeadlineComplete(id);
    setState(next);
  };

  const handleDeleteCustom = async (id: string) => {
    const next = await deleteCustomDeadline(id);
    setState(next);
    flashToast("Custom deadline removed");
  };

  const lastSyncMs =
    Math.max(
      state.syncState.lastPassiveSyncMs ?? 0,
      state.syncState.lastBackgroundSyncMs ?? 0,
    ) || undefined;
  const hasSyncedOnce = lastSyncMs !== undefined;
  const hasAnyData = hasSyncedOnce || Object.keys(state.customDeadlines).length > 0;

  return (
    <div className="relative flex h-[590px] flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
            <BookOpen className="h-3.5 w-3.5" />
          </div>
          <div>
            <h1 className="text-xs font-bold leading-tight text-slate-900 dark:text-white">
              BITS Assignment Tracker
            </h1>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              {hasSyncedOnce
                ? `Synced ${formatSyncAge(lastSyncMs, nowMs)}${state.syncState.degreeContext && state.preferences.enableBackgroundSync ? " • Auto" : ""}`
                : "Waiting for first sync"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            title="Add custom exam or milestone"
            className="flex items-center gap-0.5 rounded-md bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-indigo-700"
          >
            <Plus className="h-3 w-3" />
            Add
          </button>
          <button
            type="button"
            onClick={handleSyncNow}
            disabled={isSyncing}
            title={
              state.syncState.degreeContext
                ? "Silently refresh deadlines from Coursera"
                : "Open BITS Degree Home to sync"
            }
            className="flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RefreshCw className={`h-3 w-3 ${isSyncing ? "animate-spin" : ""}`} />
            Sync
          </button>
          <button
            type="button"
            onClick={handleToggleTheme}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            {isDark ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
          </button>
          <button
            type="button"
            onClick={() => chrome.runtime.openOptionsPage()}
            title="Settings & Export"
            className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            <Settings className="h-3 w-3" />
          </button>
        </div>
      </header>

      {/* Toast */}
      {toastMsg && (
        <div className="pointer-events-none absolute right-3 top-12 z-30 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white shadow-md dark:bg-indigo-600">
          {toastMsg}
        </div>
      )}

      {/* Session / Background Sync Warning */}
      {(state.syncState.isSessionLikelyExpired ||
        state.syncState.lastBackgroundError) && (
        <div className="flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-3.5 py-1.5 text-[11px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200">
          <span className="flex items-center gap-1.5 truncate">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            {state.syncState.isSessionLikelyExpired
              ? "Coursera session expired."
              : state.syncState.lastBackgroundError}
          </span>
          <button
            type="button"
            onClick={handleOpenBitsHome}
            className="shrink-0 font-semibold underline"
          >
            Open Coursera
          </button>
        </div>
      )}

      {/* First-Time Onboarding */}
      {loaded && !hasAnyData ? (
        <main className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-400">
            <Calendar className="h-6 w-6" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Sync Your BITS Coursera Courses
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Open your BITS Pilani B.Sc. CS Degree Home page once while signed in.
            Graded assignments, exams, grades, and live sessions will sync
            automatically in the background.
          </p>
          <button
            type="button"
            onClick={handleOpenBitsHome}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
          >
            Open BITS Degree Home
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </main>
      ) : (
        <>
          {/* Up Next Hero Card */}
          {upNext && (
            <div className="border-b border-slate-200 bg-gradient-to-r from-indigo-50 to-slate-50 px-3.5 py-2 dark:border-slate-800 dark:from-indigo-950/40 dark:to-slate-900">
              <button
                type="button"
                onClick={() => handleOpenUrl(upNext.url)}
                className="flex w-full items-center justify-between gap-2 text-left"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    <Zap className="h-3 w-3" />
                    {upNext.kind === "live"
                      ? upNext.isLiveNow
                        ? "Live Session Now"
                        : "Live Session Starting Soon"
                      : upNext.status === "overdue"
                        ? "Most Urgent (Overdue)"
                        : "Up Next"}
                  </div>
                  <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                    {upNext.title}
                  </div>
                  <div className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                    {upNext.courseName}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div
                    className={`text-xs font-bold ${
                      upNext.kind === "deadline" && upNext.status === "overdue"
                        ? "text-red-600 dark:text-red-400"
                        : "text-indigo-700 dark:text-indigo-300"
                    }`}
                  >
                    {upNext.kind === "live" && upNext.isLiveNow
                      ? "Join Now"
                      : formatRelativeCountdown(upNext.targetMs, nowMs)}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    {formatDeadlineDateTime(upNext.targetMs)}
                  </div>
                </div>
              </button>
            </div>
          )}

          {/* 7-Day Workload Strip */}
          <section className="grid grid-cols-7 gap-1 border-b border-slate-200 bg-white px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
            {next7Days.map((day) => {
              const info = workloadByDay.get(day.key);
              const isSelected = selectedDayKey === day.key;
              return (
                <button
                  key={day.key}
                  type="button"
                  onClick={() =>
                    setSelectedDayKey(isSelected ? null : day.key)
                  }
                  className={`flex flex-col items-center rounded-md py-1 transition ${
                    isSelected
                      ? "bg-indigo-600 text-white"
                      : day.isToday
                        ? "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
                        : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  <span className="text-[9px] font-medium uppercase opacity-75">
                    {day.weekday}
                  </span>
                  <span className="text-xs font-bold leading-tight">
                    {day.dayNum}
                  </span>
                  <div className="mt-0.5 flex h-1.5 items-center gap-0.5">
                    {info && info.deadlineCount > 0 && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isSelected
                            ? "bg-white"
                            : info.hasOverdue
                              ? "bg-red-500"
                              : "bg-amber-500"
                        }`}
                      />
                    )}
                    {info && info.liveCount > 0 && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isSelected ? "bg-indigo-200" : "bg-teal-500"
                        }`}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </section>

          {/* Summary Stat Strip */}
          <section className="grid grid-cols-4 gap-1.5 border-b border-slate-200 bg-white px-3.5 py-2 dark:border-slate-800 dark:bg-slate-900">
            {(
              [
                {
                  key: "overdue",
                  label: "Overdue",
                  count: counts.overdue,
                  activeRing:
                    "ring-red-400 bg-red-50 dark:bg-red-950/40 dark:ring-red-700",
                  textColor: "text-red-600 dark:text-red-400",
                },
                {
                  key: "due_soon",
                  label: "Due ≤24h",
                  count: counts.due_soon,
                  activeRing:
                    "ring-amber-400 bg-amber-50 dark:bg-amber-950/40 dark:ring-amber-700",
                  textColor: "text-amber-600 dark:text-amber-400",
                },
                {
                  key: "upcoming",
                  label: "Upcoming",
                  count: counts.upcoming,
                  activeRing:
                    "ring-blue-400 bg-blue-50 dark:bg-blue-950/40 dark:ring-blue-700",
                  textColor: "text-blue-600 dark:text-blue-400",
                },
                {
                  key: "completed",
                  label: "Done",
                  count: counts.completed,
                  activeRing:
                    "ring-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 dark:ring-emerald-700",
                  textColor: "text-emerald-600 dark:text-emerald-400",
                },
              ] as const
            ).map((card) => {
              const isSelected =
                activeTab === "assignments" && statusFilter === card.key;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => {
                    setActiveTab("assignments");
                    setStatusFilter(isSelected ? "all" : card.key);
                  }}
                  className={`rounded-lg border px-2 py-1 text-left transition ${
                    isSelected
                      ? `border-transparent ring-2 ${card.activeRing}`
                      : "border-slate-200 bg-slate-50/70 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:bg-slate-800"
                  }`}
                >
                  <div className={`text-sm font-bold leading-none ${card.textColor}`}>
                    {card.count}
                  </div>
                  <div className="mt-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-400">
                    {card.label}
                  </div>
                </button>
              );
            })}
          </section>

          {/* Tabs + Toolbar */}
          <div className="border-b border-slate-200 bg-white px-3.5 pt-2 pb-2 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-medium dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveTab("assignments")}
                  className={`rounded-md px-2 py-1 transition ${
                    activeTab === "assignments"
                      ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  Tasks ({unifiedDeadlines.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("live")}
                  className={`flex items-center gap-1 rounded-md px-2 py-1 transition ${
                    activeTab === "live"
                      ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  <Video className="h-3 w-3" />
                  Live ({upcomingEventsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("courses")}
                  className={`flex items-center gap-1 rounded-md px-2 py-1 transition ${
                    activeTab === "courses"
                      ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  <Award className="h-3 w-3" />
                  Grades
                </button>
              </div>

              {activeTab === "assignments" && (
                <div className="flex items-center gap-1">
                  {counts.retry > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setStatusFilter(statusFilter === "retry" ? "all" : "retry")
                      }
                      title="Show failed items that need retry"
                      className={`flex items-center gap-0.5 rounded-md border px-1.5 py-1 text-[10px] font-semibold transition ${
                        statusFilter === "retry"
                          ? "border-rose-400 bg-rose-100 text-rose-700 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-300"
                          : "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-400"
                      }`}
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                      {counts.retry}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setGroupMode(groupMode === "deadline" ? "course" : "deadline")
                    }
                    className="flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {groupMode === "deadline" ? (
                      <>
                        <Clock className="h-3 w-3" />
                        Date
                      </>
                    ) : (
                      <>
                        <FolderKanban className="h-3 w-3" />
                        Course
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleTogglePractice}
                    title="Show or hide ungraded practice items"
                    className={`rounded-md border px-1.5 py-1 text-[10px] font-medium transition ${
                      state.preferences.showPracticeQuizzes
                        ? "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                    }`}
                  >
                    Practice
                  </button>
                </div>
              )}

              {activeTab === "live" && (
                <button
                  type="button"
                  onClick={() => setShowPastEvents((prev) => !prev)}
                  className={`rounded-md border px-2 py-1 text-[10px] font-medium transition ${
                    showPastEvents
                      ? "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                  }`}
                >
                  {showPastEvents ? "Showing Past" : "Show Past"}
                </button>
              )}
            </div>

            {activeTab !== "courses" && (
              <div className="relative mt-2">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    activeTab === "assignments"
                      ? 'Search tasks or courses... (press "/")'
                      : "Search live sessions..."
                  }
                  className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-16 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
                />
                {(statusFilter !== "all" || selectedDayKey || searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("all");
                      setSelectedDayKey(null);
                      setSearchQuery("");
                    }}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-200"
                  >
                    Reset
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Content List */}
          <main className="flex-1 overflow-y-auto px-3 py-2">
            {activeTab === "assignments" ? (
              filteredDeadlines.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-6 text-center">
                  <ListFilter className="mb-2 h-6 w-6 text-slate-300 dark:text-slate-600" />
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    No matching deadlines
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                    Try clearing your filter or adding a custom exam/milestone.
                  </p>
                </div>
              ) : groupMode === "deadline" ? (
                <div className="space-y-1.5">
                  {filteredDeadlines.map((item) => (
                    <DeadlineCard
                      key={item.id}
                      item={item}
                      nowMs={nowMs}
                      onOpen={handleOpenUrl}
                      onToggleCustom={handleToggleCustomComplete}
                      onDeleteCustom={handleDeleteCustom}
                    />
                  ))}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {groupedByCourse.map(([courseId, group]) => {
                    const isCollapsed = Boolean(collapsedCourses[courseId]);
                    const dotClass = getCourseDotClass(group.courseName);
                    return (
                      <div key={courseId}>
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedCourses((prev) => ({
                              ...prev,
                              [courseId]: !prev[courseId],
                            }))
                          }
                          className="mb-1 flex w-full items-center justify-between rounded-md px-1.5 py-1 text-left transition hover:bg-slate-200/60 dark:hover:bg-slate-800/70"
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            {isCollapsed ? (
                              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            )}
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`}
                            />
                            <span className="truncate text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                              {group.courseName}
                            </span>
                          </span>
                          <span className="shrink-0 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            {group.overdueCount > 0 && (
                              <span className="mr-1.5 font-semibold text-red-600 dark:text-red-400">
                                {group.overdueCount} overdue
                              </span>
                            )}
                            {group.items.length}
                          </span>
                        </button>
                        {!isCollapsed && (
                          <div className="space-y-1.5">
                            {group.items.map((item) => (
                              <DeadlineCard
                                key={item.id}
                                item={item}
                                nowMs={nowMs}
                                onOpen={handleOpenUrl}
                                onToggleCustom={handleToggleCustomComplete}
                                onDeleteCustom={handleDeleteCustom}
                                hideCourseName
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            ) : activeTab === "live" ? (
              visibleEvents.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-6 text-center">
                  <Video className="mb-2 h-6 w-6 text-slate-300 dark:text-slate-600" />
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    No matching live sessions
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {visibleEvents.map((event) => (
                    <LiveEventCard
                      key={event.id}
                      event={event}
                      nowMs={nowMs}
                      onOpen={handleOpenUrl}
                    />
                  ))}
                </div>
              )
            ) : courseStats.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center py-6 text-center">
                <Award className="mb-2 h-6 w-6 text-slate-300 dark:text-slate-600" />
                <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  No graded course stats yet
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {courseStats.map((course) => {
                  const completionPct =
                    course.totalGraded > 0
                      ? Math.round(
                          (course.completedGraded / course.totalGraded) * 100,
                        )
                      : 0;
                  const avgGradePct =
                    course.gradeCount > 0
                      ? Math.round((course.gradeSum / course.gradeCount) * 100)
                      : null;
                  const dotClass = getCourseDotClass(course.courseName);

                  return (
                    <div
                      key={course.courseId}
                      className="rounded-lg border border-slate-200 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenUrl(course.courseUrl)}
                          className="flex min-w-0 items-center gap-2 text-left hover:text-indigo-600 dark:hover:text-indigo-400"
                        >
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotClass}`}
                          />
                          <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                            {course.courseName}
                          </span>
                        </button>
                        {avgGradePct !== null && (
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              avgGradePct >= 75
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                                : avgGradePct >= 50
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                  : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                            }`}
                          >
                            Avg {avgGradePct}%
                          </span>
                        )}
                      </div>

                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-indigo-600 transition-all dark:bg-indigo-500"
                          style={{ width: `${completionPct}%` }}
                        />
                      </div>

                      <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                        <span>
                          {course.completedGraded}/{course.totalGraded} graded passed ({completionPct}%)
                        </span>
                        <div className="flex items-center gap-2">
                          {course.retryCount > 0 && (
                            <span className="font-semibold text-rose-600 dark:text-rose-400">
                              {course.retryCount} retry
                            </span>
                          )}
                          {course.overdueGraded > 0 && (
                            <span className="font-semibold text-red-600 dark:text-red-400">
                              {course.overdueGraded} overdue
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </main>
        </>
      )}

      {/* Add Custom Deadline Modal */}
      {showAddModal && (
        <AddCustomDeadlineModal
          courseNames={Object.values(state.courses).map((c) => c.name)}
          onClose={() => setShowAddModal(false)}
          onSave={async (input) => {
            const next = await addCustomDeadline(input);
            setState(next);
            setShowAddModal(false);
            setActiveTab("assignments");
            flashToast("Custom deadline added");
          }}
        />
      )}
    </div>
  );
}

function DeadlineCard({
  item,
  nowMs,
  onOpen,
  onToggleCustom,
  onDeleteCustom,
  hideCourseName = false,
}: {
  item: UnifiedDeadlineItem;
  nowMs: number;
  onOpen: (url?: string) => void;
  onToggleCustom: (id: string) => void;
  onDeleteCustom: (id: string) => void;
  hideCourseName?: boolean;
}) {
  const meta = STATUS_META[item.status];
  const gradeLabel = formatGradePercent(item.grade);
  const dotClass = getCourseDotClass(item.courseName);

  return (
    <div className="group relative flex w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xs transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700">
      <div
        className={`w-1 shrink-0 ${item.needsRetry ? "bg-rose-500" : meta.barClass}`}
      />
      <div className="flex flex-1 flex-col gap-1 px-3 py-2">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpen(item.url)}
            disabled={!item.url}
            className="min-w-0 flex-1 text-left disabled:cursor-default"
          >
            <span
              className={`text-xs font-semibold leading-snug ${
                item.isComplete && !item.needsRetry
                  ? "text-slate-500 line-through dark:text-slate-400"
                  : "text-slate-900 group-hover:text-indigo-700 dark:text-slate-100 dark:group-hover:text-indigo-400"
              }`}
            >
              {item.title}
            </span>
          </button>

          <div className="flex shrink-0 items-center gap-1">
            {item.kind === "custom" && (
              <>
                <button
                  type="button"
                  onClick={() => onToggleCustom(item.id)}
                  title={item.isComplete ? "Mark incomplete" : "Mark complete"}
                  className={`rounded p-0.5 transition ${
                    item.isComplete
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                      : "text-slate-400 hover:bg-slate-100 hover:text-emerald-600 dark:hover:bg-slate-800"
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCustom(item.id)}
                  title="Delete custom deadline"
                  className="rounded p-0.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </>
            )}
            {item.url && (
              <button
                type="button"
                onClick={() => onOpen(item.url)}
                title="Open in new tab"
                className="p-0.5 text-slate-300 transition hover:text-indigo-500 dark:text-slate-600 dark:hover:text-indigo-400"
              >
                <ExternalLink className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 text-[10px]">
          {!hideCourseName && (
            <span className="inline-flex max-w-[175px] items-center gap-1 truncate rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} />
              <span className="truncate">{item.courseName}</span>
            </span>
          )}
          <span
            className={`rounded border px-1.5 py-0.5 font-medium ${meta.badgeClass}`}
          >
            {meta.label}
          </span>
          {item.isExam && (
            <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
              Exam
            </span>
          )}
          {item.kind === "custom" && (
            <span className="rounded bg-teal-100 px-1.5 py-0.5 font-medium text-teal-700 dark:bg-teal-950 dark:text-teal-300">
              Custom
            </span>
          )}
          {!item.isGraded && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              Practice
            </span>
          )}
          {gradeLabel && (
            <span
              className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-semibold ${
                item.needsRetry
                  ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                  : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
              }`}
            >
              {!item.needsRetry && <CheckCircle2 className="h-2.5 w-2.5" />}
              {gradeLabel}
              {item.needsRetry ? " • Retry" : ""}
            </span>
          )}
          {item.hasRescheduled && (
            <span className="rounded bg-purple-100 px-1.5 py-0.5 font-medium text-purple-700 dark:bg-purple-950 dark:text-purple-300">
              Rescheduled
            </span>
          )}
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>Due {formatDeadlineDateTime(item.deadlineMs)}</span>
          {!item.isComplete && (
            <span
              className={`font-semibold ${
                item.status === "overdue"
                  ? "text-red-600 dark:text-red-400"
                  : item.status === "due_soon"
                    ? "text-amber-700 dark:text-amber-400"
                    : "text-slate-600 dark:text-slate-300"
              }`}
            >
              {formatRelativeCountdown(item.deadlineMs, nowMs)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function LiveEventCard({
  event,
  nowMs,
  onOpen,
}: {
  event: LiveEvent;
  nowMs: number;
  onOpen: (url?: string) => void;
}) {
  const isLiveNow = nowMs >= event.startTimeMs && nowMs <= event.endTimeMs;
  const isPast = nowMs > event.endTimeMs;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            {isLiveNow && (
              <span className="inline-flex items-center rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                Live Now
              </span>
            )}
            <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
              {event.title}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {event.courseName}
          </p>
        </div>

        {!isPast && (
          <button
            type="button"
            onClick={() => onOpen(event.eventUrl)}
            className="inline-flex shrink-0 items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-indigo-700"
          >
            Join
            <ExternalLink className="h-3 w-3" />
          </button>
        )}
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span>{formatTimeRange(event.startTimeMs, event.endTimeMs)}</span>
        {!isPast && !isLiveNow && (
          <span className="font-semibold text-indigo-600 dark:text-indigo-400">
            {formatRelativeCountdown(event.startTimeMs, nowMs)}
          </span>
        )}
      </div>
    </div>
  );
}

function AddCustomDeadlineModal({
  courseNames,
  onClose,
  onSave,
}: {
  courseNames: string[];
  onClose: () => void;
  onSave: (input: {
    title: string;
    courseName: string;
    category: CustomDeadlineCategory;
    deadlineMs: number;
    url?: string;
  }) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [courseName, setCourseName] = useState(courseNames[0] ?? "BITS Pilani");
  const [category, setCategory] = useState<CustomDeadlineCategory>("exam");
  const [dateTime, setDateTime] = useState(() => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    tomorrow.setMinutes(0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}T23:59`;
  });
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Please enter a title.");
      return;
    }
    const deadlineMs = Date.parse(dateTime);
    if (Number.isNaN(deadlineMs)) {
      setError("Please choose a valid date and time.");
      return;
    }
    await onSave({
      title: title.trim(),
      courseName: courseName.trim() || "BITS Pilani",
      category,
      deadlineMs,
      url: url.trim() || undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Add Custom Deadline
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 space-y-2.5 text-xs">
          <div>
            <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
              Title
            </label>
            <input
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Term-End Exam Slot Booking"
              className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-900 focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                Course / Tag
              </label>
              <input
                type="text"
                list="bits-course-list"
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-900 focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <datalist id="bits-course-list">
                <option value="BITS Pilani" />
                {courseNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                Category
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as CustomDeadlineCategory)
                }
                className="w-full rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-slate-900 focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="exam">Exam</option>
                <option value="assignment">Assignment</option>
                <option value="milestone">Milestone</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
              Due Date & Time
            </label>
            <input
              type="datetime-local"
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-900 focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
              Link (optional)
            </label>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-900 focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          {error && <p className="text-[11px] font-medium text-red-600">{error}</p>}
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Save Deadline
          </button>
        </div>
      </form>
    </div>
  );
}
