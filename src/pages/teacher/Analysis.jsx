import { useEffect, useState, useMemo, useCallback } from "react";
import {
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Send,
  ClipboardList,
  Plus,
  X,
  Lock,
  Wifi,
  WifiOff,
  Search,
  Download,
  Loader2,
  Eye,
  Phone,
  Mail,
  Filter,
  BookOpen,
  Users,
  Layers,
  ArrowRight,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import AllowedLink from "@/components/shared/AllowedLink";
import { toast } from "sonner";
import SupportList from "@/components/shared/SupportList";
import { useStudentStore } from "@/stores/studentStore";
import { useModuleStore } from "@/stores/moduleStore";
import { useAuthStore } from "@/stores/authStore";
import { studentAPI, settingsAPI } from "@/lib/api";
import { socket } from "@/lib/socket";
import { attendanceOf, marksOf, percent } from "@/lib/results";

const CACHE_TTL_MS = 60 * 1000;

function readCached(key) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.ts && Date.now() - parsed.ts < CACHE_TTL_MS) {
      return parsed.value;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCached(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), value }));
  } catch {
    // ignore storage errors
  }
}

function removeCached(key) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

function WarningsSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Loading early warnings">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-xl border border-border bg-card p-4 space-y-2.5">
            <div className="h-3 w-28 rounded bg-muted" />
            <div className="h-7 w-16 rounded bg-muted" />
            <div className="h-2.5 w-32 rounded bg-muted" />
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-border bg-card p-4 flex flex-col sm:flex-row gap-3 justify-between">
        <div className="h-9 w-full sm:w-80 rounded-md bg-muted" />
        <div className="flex gap-2">
          <div className="h-9 w-36 rounded-md bg-muted" />
          <div className="h-9 w-28 rounded-md bg-muted" />
          <div className="h-9 w-28 rounded-md bg-muted" />
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="h-5 w-64 rounded bg-muted" />
        <div className="space-y-3">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="grid grid-cols-5 gap-4 items-center py-2">
              <div className="space-y-1.5">
                <div className="h-4 w-32 rounded bg-muted" />
                <div className="h-3 w-40 rounded bg-muted" />
              </div>
              <div className="space-y-1.5">
                <div className="h-4 w-28 rounded bg-muted" />
                <div className="h-3 w-20 rounded bg-muted" />
              </div>
              <div className="h-4 w-full rounded bg-muted" />
              <div className="h-6 w-24 mx-auto rounded-full bg-muted" />
              <div className="h-7 w-36 ml-auto rounded bg-muted" />
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-5 space-y-3">
        <div className="h-5 w-72 rounded bg-muted" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex justify-between py-2">
            <div className="space-y-1.5">
              <div className="h-3.5 w-48 rounded bg-muted" />
              <div className="h-3 w-64 rounded bg-muted" />
            </div>
            <div className="h-3.5 w-32 rounded bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}

const getParentContacts = (s) => {
  const names = [s.fatherName, s.motherName].filter(Boolean);
  const displayNames = names.length > 0 ? names.join(" & ") : s.parentName || null;
  const phones = Array.from(
    new Set([s.fatherPhone, s.motherPhone, s.parentPhone].filter(Boolean))
  );
  const emails = Array.from(
    new Set([s.fatherEmail, s.motherEmail, s.parentEmail].filter(Boolean))
  );
  return { displayNames, phones, emails };
};

export default function Analysis() {
  const user = useAuthStore((s) => s.user);
  const [searchParams, setSearchParams] = useSearchParams();
  const urlModuleId = searchParams.get("moduleId");
  const uid = user?.id || "anon";
  const settingsKey = `GSN_settings_cache_${uid}`;
  const interventionsKey = `GSN_interventions_cache_${uid}`;

  const {
    students,
    loading: studentsLoading,
    fetchStudents,
    intervene,
  } = useStudentStore();

  const {
    modules,
    loading: modulesLoading,
    fetchModules,
  } = useModuleStore();

  const [interventions, setInterventions] = useState(
    () => readCached(interventionsKey) || []
  );
  const [thresholds, setThresholds] = useState(() => readCached(settingsKey));
  const [auxLoading, setAuxLoading] = useState(
    () => !readCached(interventionsKey) || !readCached(settingsKey)
  );
  const [socketConnected, setSocketConnected] = useState(() => Boolean(socket.connected));

  // Class-by-class view mode & filters
  const [viewMode, setViewMode] = useState("by_class");
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState(() => urlModuleId || "all");
  const [riskFilter, setRiskFilter] = useState("all");
  const [reviewFilter, setReviewFilter] = useState("all");

  // Action & modal states
  const [busyKey, setBusyKey] = useState(null);
  const [actionModal, setActionModal] = useState(null);
  const [submittingAction, setSubmittingAction] = useState(false);
  const [actionForm, setActionForm] = useState({
    type: "Academic Support & Guidance",
    note: "",
  });

  const loadAuxData = useCallback(
    async ({ silent = false, bustCache = false } = {}) => {
      if (bustCache) {
        removeCached(interventionsKey);
        removeCached(settingsKey);
      }
      const cachedInt = !bustCache ? readCached(interventionsKey) : null;
      const cachedCfg = !bustCache ? readCached(settingsKey) : null;

      if (cachedInt && cachedCfg) {
        setInterventions(cachedInt);
        setThresholds(cachedCfg);
        setAuxLoading(false);
        return;
      }

      if (!silent) setAuxLoading(true);

      try {
        const [intRes, cfgRes] = await Promise.all([
          studentAPI.getRecentInterventions(),
          settingsAPI.get().catch(() => null),
        ]);

        if (intRes?.success && Array.isArray(intRes.interventions)) {
          setInterventions(intRes.interventions);
          writeCached(interventionsKey, intRes.interventions);
        }

        if (cfgRes?.success && cfgRes.settings) {
          const nextThresholds = {
            attendanceLimit: Number(cfgRes.settings.attendanceLimit),
            gpaWarningLimit: Number(cfgRes.settings.gpaWarningLimit),
          };
          setThresholds(nextThresholds);
          writeCached(settingsKey, nextThresholds);
        }
      } catch (err) {
        if (!silent) {
          toast.error(err?.message || "Failed to load early-warning records.");
        }
      } finally {
        setAuxLoading(false);
      }
    },
    [interventionsKey, settingsKey]
  );

  const syncAll = useCallback(
    ({ silent = true, bustCache = true } = {}) => {
      fetchStudents({ silent, bustCache });
      fetchModules({ silent, bustCache });
      loadAuxData({ silent, bustCache });
    },
    [fetchStudents, fetchModules, loadAuxData]
  );

  useEffect(() => {
    fetchStudents();
    fetchModules();
    loadAuxData();
  }, [fetchStudents, fetchModules, loadAuxData]);

  useEffect(() => {
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    const onDbChange = (e) => {
      const type = e?.detail?.type;
      if (
        type === "student_change" ||
        type === "module_change" ||
        type === "attendance_change" ||
        type === "parent_change" ||
        type === "settings_change"
      ) {
        syncAll({ silent: true, bustCache: true });
      }
    };
    window.addEventListener("GSN_db_change", onDbChange);
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      window.removeEventListener("GSN_db_change", onDbChange);
    };
  }, [syncAll]);

  const handleReviewWarning = async (student, notifyParent) => {
    const key = `${notifyParent ? "notify" : "review"}-${student.id}`;
    setBusyKey(key);
    try {
      const res = await studentAPI.reviewWarning(student.id, { notifyParent });
      if (res?.success) {
        toast.success(res.message);
        syncAll({ silent: true, bustCache: true });
      } else {
        toast.error(res?.message || "Warning review failed.");
      }
    } catch (err) {
      toast.error(err?.message || "Warning review failed.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleLogActivity = async (e) => {
    e.preventDefault();
    if (!actionModal || !actionForm.note.trim()) return;
    setSubmittingAction(true);
    try {
      const res = await intervene(
        actionModal.id,
        actionForm.type,
        actionForm.note.trim()
      );
      if (res?.success) {
        const phonesCount = res.notifiedPhones?.length || 0;
        const emailsCount = res.notifiedEmails?.length || 0;
        const extra =
          phonesCount || emailsCount
            ? ` Parents notified (${phonesCount} SMS, ${emailsCount} email${emailsCount === 1 ? "" : "s"}).`
            : "";
        toast.success(`${actionForm.type} logged for ${actionModal.name}.${extra}`);
        setActionModal(null);
        setActionForm({ type: "Academic Support & Guidance", note: "" });
        syncAll({ silent: true, bustCache: true });
      } else {
        toast.error(res?.error || "Failed to save follow-up activity.");
      }
    } catch (err) {
      toast.error(err?.message || "Failed to save activity.");
    } finally {
      setSubmittingAction(false);
    }
  };

  const flaggedStudents = useMemo(() => {
    return students.filter((s) => {
      if (s.riskLevel && s.riskLevel !== "Low") return true;
      if (
        s.attendanceRecorded !== false &&
        thresholds?.attendanceLimit != null &&
        Number(s.attendance ?? 0) < thresholds.attendanceLimit
      ) {
        return true;
      }
      if (
        s.marksRecorded !== false &&
        thresholds?.gpaWarningLimit != null &&
        Number(s.avgGrade ?? 0) < thresholds.gpaWarningLimit
      ) {
        return true;
      }
      return false;
    });
  }, [students, thresholds]);

  const studentBelongsToClass = useCallback((s, modId) => {
    if (s.moduleId === modId) return true;
    return Array.isArray(s.enrolledModuleIds) && s.enrolledModuleIds.includes(modId);
  }, []);

  const classSummaries = useMemo(() => {
    return modules.map((mod) => {
      const classStudents = students.filter((s) => studentBelongsToClass(s, mod.id));
      const classFlagged = flaggedStudents.filter((s) =>
        studentBelongsToClass(s, mod.id)
      );
      const highCount = classFlagged.filter((s) => s.riskLevel === "High").length;
      const mediumCount = classFlagged.filter((s) => s.riskLevel === "Medium").length;
      const pendingCount = classFlagged.filter((s) => !s.warningReviewed).length;
      const reviewedCount = classFlagged.length - pendingCount;
      const classStudentIds = new Set(classStudents.map((s) => s.id));
      const interventionsCount = interventions.filter(
        (iv) => iv.moduleId === mod.id || classStudentIds.has(iv.studentId)
      ).length;

      return {
        module: mod,
        totalEnrolled: classStudents.length || mod.studentCount || 0,
        flaggedCount: classFlagged.length,
        highCount,
        mediumCount,
        pendingCount,
        reviewedCount,
        interventionsCount,
      };
    });
  }, [modules, students, flaggedStudents, interventions, studentBelongsToClass]);

  useEffect(() => {
    if (!modules.length) return;
    if (urlModuleId && modules.some((m) => m.id === urlModuleId)) {
      setViewMode("by_class");
      setClassFilter(urlModuleId);
      return;
    }
    if (viewMode === "by_class") {
      const currentValid =
        classFilter !== "all" && modules.some((m) => m.id === classFilter);
      if (!currentValid) {
        const firstPending = classSummaries.find((c) => c.pendingCount > 0);
        const firstFlagged = classSummaries.find((c) => c.flaggedCount > 0);
        const defaultId =
          firstPending?.module.id || firstFlagged?.module.id || modules[0].id;
        setClassFilter(defaultId);
      }
    }
  }, [modules, urlModuleId, viewMode, classFilter, classSummaries]);

  const handleSelectClass = useCallback(
    (modId) => {
      setViewMode("by_class");
      setClassFilter(modId);
      setSearchParams({ moduleId: modId }, { replace: true });
    },
    [setSearchParams]
  );

  const handleShowAllClasses = useCallback(() => {
    setViewMode("all");
    setClassFilter("all");
    setSearchParams({}, { replace: true });
  }, [setSearchParams]);

  const activeClassSummary = useMemo(() => {
    if (viewMode !== "by_class" || classFilter === "all") return null;
    return classSummaries.find((c) => c.module.id === classFilter) || null;
  }, [viewMode, classFilter, classSummaries]);

  const classScopedFlaggedStudents = useMemo(() => {
    if (classFilter === "all") return flaggedStudents;
    return flaggedStudents.filter((s) => studentBelongsToClass(s, classFilter));
  }, [flaggedStudents, classFilter, studentBelongsToClass]);

  const classScopedInterventions = useMemo(() => {
    if (classFilter === "all") return interventions;
    const classStudentIds = new Set(
      students.filter((s) => studentBelongsToClass(s, classFilter)).map((s) => s.id)
    );
    return interventions.filter(
      (iv) => iv.moduleId === classFilter || classStudentIds.has(iv.studentId)
    );
  }, [interventions, students, classFilter, studentBelongsToClass]);

  const filteredWarnings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classScopedFlaggedStudents.filter((s) => {
      const { displayNames } = getParentContacts(s);
      const matchesSearch =
        !q ||
        s.name?.toLowerCase().includes(q) ||
        (s.regNo || "").toLowerCase().includes(q) ||
        (displayNames || "").toLowerCase().includes(q) ||
        (s.aiDescription || "").toLowerCase().includes(q);
      const matchesRisk =
        riskFilter === "all" ||
        String(s.riskLevel || "").toLowerCase() === riskFilter.toLowerCase();
      const matchesReview =
        reviewFilter === "all" ||
        (reviewFilter === "reviewed" ? Boolean(s.warningReviewed) : !s.warningReviewed);
      return matchesSearch && matchesRisk && matchesReview;
    });
  }, [classScopedFlaggedStudents, search, riskFilter, reviewFilter]);

  const kpis = useMemo(() => {
    const highCount = classScopedFlaggedStudents.filter(
      (s) => s.riskLevel === "High"
    ).length;
    const pendingCount = classScopedFlaggedStudents.filter(
      (s) => !s.warningReviewed
    ).length;
    const reviewedCount = classScopedFlaggedStudents.length - pendingCount;
    return {
      totalFlagged: classScopedFlaggedStudents.length,
      highCount,
      pendingCount,
      reviewedCount,
      interventionsCount: classScopedInterventions.length,
    };
  }, [classScopedFlaggedStudents, classScopedInterventions.length]);

  const getWarningReasonText = useCallback(
    (s) => {
      if (s.aiDescription) return s.aiDescription;
      const parts = [];
      if (
        thresholds?.attendanceLimit != null &&
        Number(s.attendance ?? 0) < thresholds.attendanceLimit
      ) {
        parts.push(
          `Attendance ${s.attendance ?? 0}% below ${thresholds.attendanceLimit}% target`
        );
      }
      if (
        thresholds?.gpaWarningLimit != null &&
        Number(s.avgGrade ?? 0) < thresholds.gpaWarningLimit
      ) {
        parts.push(
          `Average marks ${s.avgGrade ?? 0}% below ${thresholds.gpaWarningLimit}% threshold`
        );
      }
      if (s.discipline && s.discipline !== "Excellent" && s.discipline !== "Good") {
        parts.push(`Discipline status: ${s.discipline}`);
      }
      return parts.length > 0 ? parts.join(" • ") : `${s.riskLevel} retention risk`;
    },
    [thresholds]
  );

  const handleExportCsv = () => {
    if (filteredWarnings.length === 0) {
      toast.error("No flagged warnings match your filters.");
      return;
    }
    const headers = [
      "Reg No",
      "Student Name",
      "Class",
      "Attendance (%)",
      "Average Marks (%)",
      "Risk Level",
      "Review Status",
      "Reviewed Date",
      "Parents",
      "Parent Phones",
      "Parent Emails",
      "Assessment",
    ];
    const escapeCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = filteredWarnings.map((s) => {
      const { displayNames, phones, emails } = getParentContacts(s);
      return [
        s.regNo || s.id,
        s.name,
        s.courseCode ? `${s.courseCode} (${s.level || ""})` : s.level || "",
        attendanceOf(s) ?? "Not recorded",
        marksOf(s) ?? "Not recorded",
        s.riskLevel || "",
        s.warningReviewed ? "Reviewed" : "Pending Review",
        s.warningReviewedAt || "",
        displayNames || "",
        phones.join(" / "),
        emails.join("; "),
        getWarningReasonText(s),
      ]
        .map(escapeCell)
        .join(",");
    });
    const csv = [headers.map(escapeCell).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = activeClassSummary
      ? `${activeClassSummary.module.code}-early-warnings.csv`
      : "teacher-early-warnings.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredWarnings.length} warning records to CSV.`);
  };

  const isInitialLoading =
    (studentsLoading || modulesLoading || auxLoading) &&
    students.length === 0 &&
    interventions.length === 0;

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Early-Warning Review &amp; Intervention Follow-Ups
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                socketConnected
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                  : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
              }`}
              title={socketConnected ? "Socket.io connected" : "Socket.io disconnected"}
            >
              {socketConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {socketConnected ? "Live Sync" : "Offline"}
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Review database-flagged warnings before sending parent SMS/email alerts, or record tutoring calls &amp; meetings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {modules.length > 0 && (
            <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5">
              <button
                type="button"
                onClick={() => {
                  if (classFilter === "all" && modules[0]) {
                    handleSelectClass(modules[0].id);
                  } else {
                    setViewMode("by_class");
                  }
                }}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === "by_class"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Class-by-Class
              </button>
              <button
                type="button"
                onClick={handleShowAllClasses}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === "all"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                All Classes ({modules.length})
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredWarnings.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-xs text-muted-foreground">
        <Lock className="h-4 w-4 text-primary shrink-0" />
        <span>
          <strong className="text-foreground">Class-by-Class Review Workflow:</strong> Select a class below to focus strictly on that class&apos;s flagged learners, confirm warnings, notify both parents via SMS &amp; email, and log follow-ups.
        </span>
      </div>

      {isInitialLoading ? (
        <WarningsSkeleton />
      ) : (
        <>
          {/* Class-by-Class Selector Cards */}
          {modules.length > 0 && (
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-primary" />
                    Select Class to Manage ({modules.length} Assigned{" "}
                    {modules.length === 1 ? "Class" : "Classes"})
                  </h2>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Work through warnings one class at a time so each class&apos;s reviews and parent contacts stay organized.
                  </p>
                </div>
                {viewMode === "by_class" && activeClassSummary && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 text-primary px-2.5 py-1 text-[11px] font-semibold">
                    Focused on {activeClassSummary.module.code}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {classSummaries.map((item) => {
                  const isSelected =
                    viewMode === "by_class" && classFilter === item.module.id;
                  return (
                    <button
                      key={item.module.id}
                      type="button"
                      onClick={() => handleSelectClass(item.module.id)}
                      className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                        isSelected
                          ? "border-primary bg-primary/5 ring-2 ring-primary/20 shadow-xs"
                          : "border-border bg-background/60 hover:bg-muted/40 hover:border-primary/40"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wide ${
                              isSelected
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted text-foreground"
                            }`}
                          >
                            {item.module.code}
                          </span>
                          {item.module.level && (
                            <span className="text-[10px] font-medium text-muted-foreground">
                              {item.module.level}
                            </span>
                          )}
                        </div>

                        {item.pendingCount > 0 ? (
                          <span className="shrink-0 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 px-2 py-0.5 text-[10px] font-bold">
                            {item.pendingCount} Pending
                          </span>
                        ) : item.flaggedCount > 0 ? (
                          <span className="shrink-0 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 text-[10px] font-bold">
                            Reviewed
                          </span>
                        ) : (
                          <span className="shrink-0 rounded-full bg-muted text-muted-foreground px-2 py-0.5 text-[10px] font-semibold">
                            Clear
                          </span>
                        )}
                      </div>

                      <div
                        className="mt-2 text-xs font-semibold text-foreground truncate"
                        title={item.module.name}
                      >
                        {item.module.name}
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3 w-3" />
                          {item.totalEnrolled} students
                        </span>
                        <span
                          className={`font-semibold ${
                            item.flaggedCount > 0
                              ? "text-[color:var(--risk-high)]"
                              : "text-muted-foreground"
                          }`}
                        >
                          {item.flaggedCount} flagged
                          {item.highCount > 0 ? ` (${item.highCount} High)` : ""}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {activeClassSummary && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border/80 bg-muted/25 px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-foreground">
                      {activeClassSummary.module.code} &mdash;{" "}
                      {activeClassSummary.module.name}
                    </span>
                    <span className="text-muted-foreground">
                      &bull; {activeClassSummary.totalEnrolled} enrolled &bull;{" "}
                      {activeClassSummary.interventionsCount} recorded follow-ups
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <AllowedLink
                      to={`/teacher/attendance?moduleId=${activeClassSummary.module.id}`}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1 font-semibold text-foreground hover:bg-muted"
                    >
                      Attendance <ArrowRight className="h-3 w-3" />
                    </AllowedLink>
                    <AllowedLink
                      to={`/teacher/enter-marks?moduleId=${activeClassSummary.module.id}`}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1 font-semibold text-foreground hover:bg-muted"
                    >
                      Enter Marks <ArrowRight className="h-3 w-3" />
                    </AllowedLink>
                    <AllowedLink
                      to={`/teacher/my-classes/${activeClassSummary.module.id}`}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1 font-semibold text-primary hover:bg-muted"
                    >
                      Class Roster <ArrowRight className="h-3 w-3" />
                    </AllowedLink>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeClassSummary && <SupportList moduleId={activeClassSummary.module.id} />}

          {/* Live KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Flagged Students
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-[color:var(--risk-high)]">
                {kpis.totalFlagged}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                {kpis.highCount} High Risk{" "}
                {activeClassSummary
                  ? `in ${activeClassSummary.module.code}`
                  : "across classes"}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Pending Teacher Review
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-amber-600 dark:text-amber-400">
                {kpis.pendingCount}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                {kpis.reviewedCount} reviewed &amp; confirmed
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Active Policy Thresholds
              </div>
              <div className="mt-1.5 text-lg font-extrabold text-foreground">
                {thresholds
                  ? `Att ${thresholds.attendanceLimit}% • Marks ${thresholds.gpaWarningLimit}%`
                  : "Loading..."}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                Synced from school settings
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Recorded Follow-Ups
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {kpis.interventionsCount}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                {activeClassSummary
                  ? `Follow-ups for ${activeClassSummary.module.code}`
                  : "Calls, guidance & parent alerts"}
              </div>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="rounded-xl border border-border bg-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder={
                  activeClassSummary
                    ? `Search ${activeClassSummary.module.code} by student, Reg No, parent, or reason...`
                    : "Search warnings by student, Reg No, parent, or reason..."
                }
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-8 text-xs text-foreground focus:border-primary focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <Filter className="h-4 w-4 text-muted-foreground" />
                <select
                  aria-label="Filter by class"
                  value={classFilter}
                  onChange={(e) =>
                    e.target.value === "all"
                      ? handleShowAllClasses()
                      : handleSelectClass(e.target.value)
                  }
                  className="rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  <option value="all">All Classes ({modules.length})</option>
                  {modules.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} — {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <select
                aria-label="Filter by risk level"
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value)}
                className="rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="all">All Risk Levels</option>
                <option value="High">High Risk</option>
                <option value="Medium">Medium Risk</option>
              </select>

              <select
                aria-label="Filter by review status"
                value={reviewFilter}
                onChange={(e) => setReviewFilter(e.target.value)}
                className="rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending Review</option>
                <option value="reviewed">Reviewed</option>
              </select>

              {(search || riskFilter !== "all" || reviewFilter !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setRiskFilter("all");
                    setReviewFilter("all");
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" /> Reset
                </button>
              )}
            </div>
          </div>

          {/* Flagged Assigned Students Table */}
          <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3 gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-[color:var(--risk-high)]" />
                <h2 className="text-base font-bold text-foreground">
                  Warnings Requiring Teacher Review
                  {activeClassSummary ? ` — ${activeClassSummary.module.code}` : ""} (
                  {filteredWarnings.length})
                </h2>
              </div>
              {filteredWarnings.length !== classScopedFlaggedStudents.length && (
                <span className="text-[11px] text-muted-foreground">
                  Showing {filteredWarnings.length} of{" "}
                  {classScopedFlaggedStudents.length} flagged
                  {activeClassSummary ? ` in ${activeClassSummary.module.code}` : ""}
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-border text-xs">
                <thead className="bg-muted/30">
                  <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                    <th className="px-4 py-3 font-semibold">Assigned Student</th>
                    <th className="px-4 py-3 font-semibold">Subject / Metrics</th>
                    <th className="px-4 py-3 font-semibold">Warning Assessment</th>
                    <th className="px-4 py-3 text-center font-semibold">Review Status</th>
                    <th className="px-4 py-3 text-right font-semibold">Review &amp; Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {filteredWarnings.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-muted-foreground">
                        {classScopedFlaggedStudents.length === 0
                          ? activeClassSummary
                            ? `No early-warning alerts in ${activeClassSummary.module.code}.`
                            : "No early-warning alerts in your assigned classes."
                          : "No warnings match your selected filters."}
                      </td>
                    </tr>
                  ) : (
                    filteredWarnings.map((s) => {
                      const { displayNames, phones, emails } = getParentContacts(s);
                      const isReviewing = busyKey === `review-${s.id}`;
                      const isNotifying = busyKey === `notify-${s.id}`;
                      const rowBusy = isReviewing || isNotifying;

                      return (
                        <tr key={s.id} className="hover:bg-accent/20 transition-colors">
                          <td className="px-4 py-3">
                            <AllowedLink
                              to={`/teacher/student-performance/${s.id}`}
                              className="font-semibold text-foreground hover:text-primary hover:underline"
                            >
                              {s.name}
                            </AllowedLink>
                            <div className="text-[11px] text-muted-foreground flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
                              {s.regNo && <span className="font-mono font-semibold">{s.regNo}</span>}
                              {s.regNo && <span>&bull;</span>}
                              <span>{displayNames || "No parent linked"}</span>
                              {phones.length > 0 && (
                                <>
                                  <span>&bull;</span>
                                  <span className="inline-flex items-center gap-0.5">
                                    <Phone className="h-2.5 w-2.5" /> {phones.length}
                                  </span>
                                </>
                              )}
                              {emails.length > 0 && (
                                <>
                                  <span>&bull;</span>
                                  <span className="inline-flex items-center gap-0.5">
                                    <Mail className="h-2.5 w-2.5" /> {emails.length}
                                  </span>
                                </>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-bold text-foreground">
                              Attendance: {percent(attendanceOf(s))} &bull; Marks: {percent(marksOf(s))}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-bold ${
                                  s.riskLevel === "High"
                                    ? "text-[color:var(--risk-high)]"
                                    : "text-amber-600 dark:text-amber-400"
                                }`}
                              >
                                <AlertTriangle className="h-3 w-3" /> {s.riskLevel} Risk
                              </span>
                              {s.courseCode && (
                                <span className="text-[10px] text-muted-foreground">
                                  &bull; {s.courseCode}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground max-w-sm">
                            {getWarningReasonText(s)}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                s.warningReviewed
                                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                  : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                              }`}
                            >
                              {s.warningReviewed
                                ? `Reviewed (${s.warningReviewedAt || "Confirmed"})`
                                : "Pending Review"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              <AllowedLink
                                to={`/teacher/student-performance/${s.id}`}
                                className="p-1.5 rounded border border-border text-muted-foreground hover:text-primary"
                                title="View Student Profile"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </AllowedLink>
                              {!s.warningReviewed && (
                                <button
                                  type="button"
                                  disabled={rowBusy}
                                  onClick={() => handleReviewWarning(s, false)}
                                  className="inline-flex h-7 items-center gap-1 rounded border border-border bg-background px-2.5 text-[11px] font-semibold hover:bg-muted disabled:opacity-60 cursor-pointer"
                                >
                                  {isReviewing ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                  )}
                                  {isReviewing ? "Saving..." : "Review Only"}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() => handleReviewWarning(s, true)}
                                className="inline-flex h-7 items-center gap-1 rounded bg-primary px-2.5 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 cursor-pointer"
                              >
                                {isNotifying ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Send className="h-3 w-3" />
                                )}
                                {isNotifying ? "Sending..." : "Notify Parents (SMS & Email)"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActionModal(s);
                                  setActionForm({
                                    type: "Academic Support & Guidance",
                                    note: "",
                                  });
                                }}
                                className="inline-flex h-7 items-center gap-1 rounded border border-border bg-background px-2.5 text-[11px] font-semibold hover:bg-muted cursor-pointer"
                              >
                                <Plus className="h-3 w-3" /> Log Action
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Follow-Up Activity Log */}
          <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-emerald-600" />
                <h2 className="text-base font-bold text-foreground">
                  Recorded Interventions, Calls, Meetings &amp; Guidance
                  {activeClassSummary ? ` — ${activeClassSummary.module.code}` : ""} (
                  {classScopedInterventions.length})
                </h2>
              </div>
            </div>

            {classScopedInterventions.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                {activeClassSummary
                  ? `No interventions logged for ${activeClassSummary.module.code} yet.`
                  : "No interventions logged for your students yet."}
              </p>
            ) : (
              <div className="divide-y divide-border/60 text-xs">
                {classScopedInterventions.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div>
                      <AllowedLink
                        to={`/teacher/student-performance/${inv.studentId}`}
                        className="font-bold text-foreground hover:text-primary hover:underline"
                      >
                        {inv.studentName}
                      </AllowedLink>{" "}
                      &mdash; <span className="font-semibold text-primary">{inv.type}</span>
                      <p className="text-[11px] text-muted-foreground mt-0.5">{inv.note}</p>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      <span>
                        {inv.date} &bull; {inv.teacherName || "Teacher"}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          inv.status === "Parent Notified"
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : "bg-muted text-foreground"
                        }`}
                      >
                        {inv.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Modal */}
      {actionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  Record Follow-Up ({actionModal.name})
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  Saves record to DB &amp; alerts linked father/mother contacts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleLogActivity} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">
                  Support / Intervention Type
                </label>
                <select
                  value={actionForm.type}
                  onChange={(e) => setActionForm({ ...actionForm, type: e.target.value })}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  <option value="Academic Support & Guidance">
                    Academic Support &amp; Guidance
                  </option>
                  <option value="Parent Phone Call">Parent Phone Call</option>
                  <option value="Parent-Teacher Meeting">Parent-Teacher Meeting</option>
                  <option value="Counseling Referral">Counseling Referral</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">
                  Summary &amp; Guidance Given *
                </label>
                <textarea
                  rows={4}
                  required
                  value={actionForm.note}
                  onChange={(e) => setActionForm({ ...actionForm, note: e.target.value })}
                  placeholder="Enter academic guidance, remedial plan, or parent call summary..."
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground resize-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={submittingAction}
                  onClick={() => setActionModal(null)}
                  className="rounded-md border border-border px-4 py-2 text-xs font-semibold text-muted-foreground cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingAction}
                  className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-60 cursor-pointer"
                >
                  {submittingAction && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {submittingAction ? "Saving..." : "Save Record"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
