import { useState, useEffect, useMemo, useCallback } from "react";
import {
  Search,
  Filter,
  ShieldAlert,
  AlertTriangle,
  X,
  Eye,
  Loader2,
  HeartHandshake,
  CheckCircle2,
  Send,
  UserPlus,
  BookOpen,
  LayoutGrid,
  List,
  Users,
  RefreshCw,
  Wifi,
  WifiOff,
  Download,
  TrendingUp,
  Clock,
  Phone,
  Mail,
} from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate } from "react-router-dom";
import { useStudentStore } from "@/stores/studentStore";
import { useModuleStore } from "@/stores/moduleStore";
import { useAuthStore } from "@/stores/authStore";
import { studentAPI, settingsAPI } from "@/lib/api";
import { socket } from "@/lib/socket";

const SETTINGS_CACHE_TTL_MS = 60 * 1000;

function getSettingsCacheKey(uid) {
  return `GSN_settings_cache_${uid || "anon"}`;
}

function readSettingsCache(uid) {
  try {
    const raw = sessionStorage.getItem(getSettingsCacheKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.ts && Date.now() - parsed.ts < SETTINGS_CACHE_TTL_MS && parsed.settings) {
      return parsed.settings;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeSettingsCache(uid, settings) {
  try {
    sessionStorage.setItem(
      getSettingsCacheKey(uid),
      JSON.stringify({ ts: Date.now(), settings })
    );
  } catch {
    // ignore storage errors
  }
}

function clearSettingsCache(uid) {
  try {
    sessionStorage.removeItem(getSettingsCacheKey(uid));
  } catch {
    // ignore storage errors
  }
}

function StudentsSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Loading class rosters">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-xl border border-border bg-card p-4 space-y-3 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <div className="h-3 w-24 rounded bg-muted" />
              <div className="h-8 w-8 rounded-lg bg-muted" />
            </div>
            <div className="h-7 w-16 rounded bg-muted" />
            <div className="h-2.5 w-32 rounded bg-muted" />
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3 justify-between">
          <div className="h-9 w-full sm:w-80 rounded-md bg-muted" />
          <div className="flex gap-2">
            <div className="h-9 w-44 rounded-md bg-muted" />
            <div className="h-9 w-32 rounded-md bg-muted" />
            <div className="h-9 w-36 rounded-md bg-muted" />
          </div>
        </div>
        <div className="flex gap-2 pt-2 border-t border-border/60">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-6 w-28 rounded-full bg-muted" />
          ))}
        </div>
      </div>

      {[0, 1].map((card) => (
        <div
          key={card}
          className="rounded-xl border border-border bg-card overflow-hidden shadow-xs"
        >
          <div className="h-16 bg-muted/40 border-b border-border px-5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-muted" />
              <div className="space-y-2">
                <div className="h-4 w-48 rounded bg-muted" />
                <div className="h-3 w-36 rounded bg-muted" />
              </div>
            </div>
            <div className="h-8 w-36 rounded-lg bg-muted" />
          </div>
          <div className="p-4 space-y-3">
            {[0, 1, 2].map((row) => (
              <div key={row} className="grid grid-cols-5 gap-4 items-center py-2">
                <div className="col-span-2 space-y-1.5">
                  <div className="h-3.5 w-40 rounded bg-muted" />
                  <div className="h-2.5 w-56 rounded bg-muted" />
                </div>
                <div className="h-4 w-12 mx-auto rounded bg-muted" />
                <div className="h-4 w-16 mx-auto rounded bg-muted" />
                <div className="h-7 w-28 ml-auto rounded bg-muted" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const formatParentSummary = (s) => {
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

export default function Students() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const uid = user?.id || "anon";

  const {
    students,
    loading: studentsLoading,
    refreshing: studentsRefreshing,
    error: studentsError,
    fetchStudents,
    addStudent,
    intervene,
  } = useStudentStore();

  const {
    modules,
    loading: modulesLoading,
    refreshing: modulesRefreshing,
    fetchModules,
  } = useModuleStore();

  const [thresholds, setThresholds] = useState(() => readSettingsCache(uid));
  const [refreshingSettings, setRefreshingSettings] = useState(false);
  const [socketConnected, setSocketConnected] = useState(() => Boolean(socket.connected));

  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("all");
  const [riskFilter, setRiskFilter] = useState("all");
  const [viewMode, setViewMode] = useState("grouped"); // "grouped" | "table"

  // Support / intervention modal state
  const [supportModalStudent, setSupportModalStudent] = useState(null);
  const [submittingSupport, setSubmittingSupport] = useState(false);
  const [supportForm, setSupportForm] = useState({
    type: "Academic Support & Guidance",
    note: "",
  });

  // Per-row review & SMS loading state
  const [reviewingId, setReviewingId] = useState(null);

  // Quick Register student modal state
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [registerForm, setRegisterForm] = useState({
    name: "",
    email: "",
    regNo: "",
    moduleId: "",
    level: "",
    department: "",
    fatherName: "",
    fatherPhone: "",
    fatherEmail: "",
    motherName: "",
    motherPhone: "",
    motherEmail: "",
  });

  const loadSettings = useCallback(
    async ({ bustCache = false } = {}) => {
      if (bustCache) clearSettingsCache(uid);
      const cached = !bustCache ? readSettingsCache(uid) : null;
      if (cached) {
        setThresholds(cached);
        return;
      }
      setRefreshingSettings(true);
      try {
        const res = await settingsAPI.get();
        if (res?.success && res.settings) {
          const next = {
            attendanceLimit: Number(res.settings.attendanceLimit),
            gpaWarningLimit: Number(res.settings.gpaWarningLimit),
          };
          setThresholds(next);
          writeSettingsCache(uid, next);
        }
      } catch {
        // non-fatal if offline; thresholds stay null until fetched
      } finally {
        setRefreshingSettings(false);
      }
    },
    [uid]
  );

  const syncAll = useCallback(
    ({ silent = true, bustCache = true } = {}) => {
      fetchStudents({ silent, bustCache });
      fetchModules({ silent, bustCache });
      loadSettings({ bustCache });
    },
    [fetchStudents, fetchModules, loadSettings]
  );

  useEffect(() => {
    fetchStudents();
    fetchModules();
    loadSettings();
  }, [fetchStudents, fetchModules, loadSettings]);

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

  const availableLevels = useMemo(() => {
    const set = new Set(modules.map((m) => m.level).filter(Boolean));
    ["Senior 1", "Senior 2", "Senior 3", "Senior 4", "Senior 5", "Senior 6", "Primary 4", "Primary 5", "Primary 6"].forEach(
      (lvl) => set.add(lvl)
    );
    return Array.from(set);
  }, [modules]);

  const openRegisterModal = (preselectedModuleId = "") => {
    const targetMod =
      modules.find((m) => m.id === preselectedModuleId) ||
      modules.find((m) => m.id === courseFilter) ||
      modules[0];

    setRegisterForm({
      name: "",
      email: "",
      regNo: "",
      moduleId: targetMod?.id || "",
      level: targetMod?.level || availableLevels[0] || "",
      department: targetMod?.department || "",
      fatherName: "",
      fatherPhone: "",
      fatherEmail: "",
      motherName: "",
      motherPhone: "",
      motherEmail: "",
    });
    setIsRegisterOpen(true);
  };

  const handleModuleSelectChange = (modId) => {
    const targetMod = modules.find((m) => m.id === modId);
    setRegisterForm((prev) => ({
      ...prev,
      moduleId: modId,
      level: targetMod?.level || prev.level,
      department: targetMod?.department || prev.department,
    }));
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!registerForm.name.trim() || !registerForm.email.trim()) {
      toast.error("Student full name and email are required.");
      return;
    }
    if (!registerForm.moduleId) {
      toast.error("Please select a class before registering a student.");
      return;
    }

    setRegistering(true);
    try {
      const payload = {
        name: registerForm.name.trim(),
        email: registerForm.email.trim(),
        regNo: registerForm.regNo.trim() || undefined,
        moduleId: registerForm.moduleId,
        level: registerForm.level || undefined,
        department: registerForm.department || undefined,
        fatherName: registerForm.fatherName.trim() || undefined,
        fatherPhone: registerForm.fatherPhone.trim() || undefined,
        fatherEmail: registerForm.fatherEmail.trim() || undefined,
        motherName: registerForm.motherName.trim() || undefined,
        motherPhone: registerForm.motherPhone.trim() || undefined,
        motherEmail: registerForm.motherEmail.trim() || undefined,
      };

      const res = await addStudent(payload);
      if (res?.success) {
        toast.success(
          `${res.student.name} registered! Reg No: ${res.student.regNo}`
        );
        setIsRegisterOpen(false);
        fetchModules({ silent: true, bustCache: true });
      } else {
        toast.error(res?.error || "Failed to register student.");
      }
    } catch (err) {
      toast.error(err?.message || "Failed to register student.");
    } finally {
      setRegistering(false);
    }
  };

  const handleSupportSubmit = async (e) => {
    e.preventDefault();
    if (!supportModalStudent || !supportForm.note.trim()) return;
    setSubmittingSupport(true);
    try {
      const res = await intervene(
        supportModalStudent.id,
        supportForm.type,
        supportForm.note.trim()
      );
      if (res?.success) {
        toast.success(
          `${supportForm.type} saved and parent notification queued for ${supportModalStudent.name}.`
        );
        setSupportModalStudent(null);
        setSupportForm({ type: "Academic Support & Guidance", note: "" });
        fetchStudents({ silent: true, bustCache: true });
      } else {
        toast.error(res?.error || "Failed to save activity.");
      }
    } catch (err) {
      toast.error(err?.message || "Failed to record follow-up.");
    } finally {
      setSubmittingSupport(false);
    }
  };

  const handleReviewAndNotify = async (s) => {
    setReviewingId(s.id);
    try {
      const res = await studentAPI.reviewWarning(s.id, { notifyParent: true });
      if (res?.success) {
        toast.success(res.message);
        fetchStudents({ silent: true, bustCache: true });
      } else {
        toast.error(res?.message || "Failed to review warning.");
      }
    } catch (err) {
      toast.error(err?.message || "Failed to review & notify parent.");
    } finally {
      setReviewingId(null);
    }
  };

  const studentBelongsToModule = useCallback((s, modId) => {
    if (s.moduleId === modId) return true;
    return Array.isArray(s.enrolledModuleIds) && s.enrolledModuleIds.includes(modId);
  }, []);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      const { displayNames, phones, emails } = formatParentSummary(s);
      const matchesSearch =
        !q ||
        s.name?.toLowerCase().includes(q) ||
        s.email?.toLowerCase().includes(q) ||
        (s.regNo || "").toLowerCase().includes(q) ||
        (s.id || "").toLowerCase().includes(q) ||
        (displayNames || "").toLowerCase().includes(q) ||
        phones.some((p) => p.toLowerCase().includes(q)) ||
        emails.some((em) => em.toLowerCase().includes(q));

      const matchesCourse =
        courseFilter === "all" || studentBelongsToModule(s, courseFilter);
      const matchesRisk =
        riskFilter === "all" ||
        String(s.riskLevel || "").toLowerCase() === riskFilter.toLowerCase();

      return matchesSearch && matchesCourse && matchesRisk;
    });
  }, [students, search, courseFilter, riskFilter, studentBelongsToModule]);

  const classSections = useMemo(() => {
    const visibleModules =
      courseFilter === "all" ? modules : modules.filter((m) => m.id === courseFilter);
    return visibleModules.map((mod) => ({
      module: mod,
      students: filteredStudents.filter((s) => studentBelongsToModule(s, mod.id)),
    }));
  }, [modules, filteredStudents, courseFilter, studentBelongsToModule]);

  const kpis = useMemo(() => {
    const total = students.length;
    const highRisk = students.filter((s) => s.riskLevel === "High").length;
    const mediumRisk = students.filter((s) => s.riskLevel === "Medium").length;
    const avgAttendance =
      total > 0
        ? Math.round(students.reduce((sum, s) => sum + Number(s.attendance ?? 0), 0) / total)
        : 0;
    const avgGrade =
      total > 0
        ? Math.round(students.reduce((sum, s) => sum + Number(s.avgGrade ?? 0), 0) / total)
        : 0;
    return { total, highRisk, mediumRisk, avgAttendance, avgGrade };
  }, [students]);

  const handleExportCsv = () => {
    if (filteredStudents.length === 0) {
      toast.error("No student records match your current filters.");
      return;
    }
    const headers = [
      "Reg No",
      "Student ID",
      "Name",
      "Email",
      "Class Code",
      "Class Name",
      "Level",
      "Attendance (%)",
      "CAT",
      "Exam",
      "Average Marks (%)",
      "Risk Level",
      "Parents / Guardians",
      "Parent Phones",
      "Parent Emails",
    ];
    const escapeCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = filteredStudents.map((s) => {
      const { displayNames, phones, emails } = formatParentSummary(s);
      return [
        s.regNo || "",
        s.id,
        s.name,
        s.email,
        s.courseCode || "",
        s.courseName || "",
        s.level || "",
        s.attendance ?? 0,
        s.cat ?? 0,
        s.exam ?? 0,
        s.avgGrade ?? 0,
        s.riskLevel || "",
        displayNames || "",
        phones.join(" / "),
        emails.join("; "),
      ]
        .map(escapeCell)
        .join(",");
    });
    const csv = [headers.map(escapeCell).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const activeMod = modules.find((m) => m.id === courseFilter);
    link.download = `${activeMod ? activeMod.code : "all-classes"}-students.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredStudents.length} students to CSV.`);
  };

  const isRefreshing = studentsRefreshing || modulesRefreshing || refreshingSettings;
  const isInitialLoading =
    (studentsLoading || modulesLoading) && students.length === 0 && modules.length === 0;
  const attendanceMin = thresholds?.attendanceLimit;
  const gpaMin = thresholds?.gpaWarningLimit;

  const renderStudentRow = (s, classLabel) => {
    const { displayNames, phones, emails } = formatParentSummary(s);
    const attLow = attendanceMin != null && Number(s.attendance ?? 0) < attendanceMin;
    const gradeLow = gpaMin != null && Number(s.avgGrade ?? 0) < gpaMin;
    const isReviewing = reviewingId === s.id;

    return (
      <tr key={`${classLabel || "all"}-${s.id}`} className="hover:bg-accent/20 transition-colors">
        <td className="px-4 py-3">
          <Link
            to={`/teacher/student-performance/${s.id}`}
            className="font-semibold text-foreground hover:text-primary transition-colors"
          >
            {s.name}
          </Link>
          <div className="text-[11px] text-muted-foreground flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
            <span className="font-mono font-semibold">{s.regNo || s.id}</span>
            <span>&bull;</span>
            <span>{displayNames || "No parent linked"}</span>
            {phones.length > 0 && (
              <>
                <span>&bull;</span>
                <span className="inline-flex items-center gap-0.5 text-foreground/80">
                  <Phone className="h-2.5 w-2.5" />
                  {phones.length} phone{phones.length > 1 ? "s" : ""}
                </span>
              </>
            )}
            {emails.length > 0 && (
              <>
                <span>&bull;</span>
                <span className="inline-flex items-center gap-0.5 text-foreground/80">
                  <Mail className="h-2.5 w-2.5" />
                  {emails.length} email{emails.length > 1 ? "s" : ""}
                </span>
              </>
            )}
          </div>
        </td>
        {!classLabel && (
          <td className="px-4 py-3 text-muted-foreground">
            {s.courseCode ? `${s.courseCode} — ${s.courseName}` : s.courseName || "Unassigned"}{" "}
            {s.level ? `(${s.level})` : ""}
          </td>
        )}
        <td className="px-4 py-3 text-center">
          <span
            className={`font-bold ${attLow ? "text-[color:var(--risk-high)]" : "text-foreground"}`}
          >
            {s.attendance ?? 0}%
          </span>
          {Number(s.missedDays) > 0 && (
            <div className="text-[10px] font-semibold text-red-600 dark:text-red-400">
              {s.missedDays} missed
            </div>
          )}
        </td>
        <td className="px-4 py-3 text-center">
          <span
            className={`font-bold ${gradeLow ? "text-[color:var(--risk-high)]" : "text-foreground"}`}
          >
            {s.avgGrade ?? 0}%
          </span>
          <div className="text-[10px] text-muted-foreground">
            CAT {s.cat ?? 0} + Exam {s.exam ?? 0}
          </div>
        </td>
        <td className="px-4 py-3 text-center">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
              s.riskLevel === "High"
                ? "bg-[color:var(--risk-high)]/15 text-[color:var(--risk-high)]"
                : s.riskLevel === "Medium"
                  ? "bg-[color:var(--risk-medium)]/15 text-[color:var(--risk-medium)]"
                  : "bg-[color:var(--risk-low)]/15 text-[color:var(--risk-low)]"
            }`}
          >
            {s.riskLevel === "High" && <ShieldAlert className="h-3 w-3" />}
            {s.riskLevel === "Medium" && <AlertTriangle className="h-3 w-3" />}
            {s.riskLevel}
          </span>
          {s.warningReviewed && (
            <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
              Reviewed &check;
            </div>
          )}
        </td>
        <td className="px-4 py-3 text-right">
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => navigate(`/teacher/student-performance/${s.id}`)}
              className="p-1.5 rounded border border-border text-muted-foreground hover:text-primary cursor-pointer"
              title="View Student Progress & History"
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSupportModalStudent(s);
                setSupportForm({ type: "Academic Support & Guidance", note: "" });
              }}
              className="inline-flex h-7 items-center gap-1 rounded border border-border bg-background px-2.5 text-[11px] font-semibold hover:bg-muted cursor-pointer"
              title="Record Intervention, Guidance, Call, or Meeting"
            >
              <HeartHandshake className="h-3 w-3 text-emerald-600" /> Support / Call
            </button>
            {s.riskLevel !== "Low" && (
              <button
                type="button"
                disabled={isReviewing}
                onClick={() => handleReviewAndNotify(s)}
                className="inline-flex h-7 items-center gap-1 rounded bg-primary px-2.5 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 cursor-pointer"
                title="Review warning and notify parents via SMS & Email"
              >
                {isReviewing ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : s.warningReviewed ? (
                  <Send className="h-3 w-3" />
                ) : (
                  <CheckCircle2 className="h-3 w-3" />
                )}
                {isReviewing ? "Sending..." : "Review & SMS"}
              </button>
            )}
          </div>
        </td>
      </tr>
    );
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Students &amp; Class Rosters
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
            Live database rosters organized class by class with dual-parent issue notifications.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => syncAll({ silent: true, bustCache: true })}
            disabled={isRefreshing}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50 cursor-pointer"
            title="Refresh live data from database"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredStudents.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50 cursor-pointer"
            title="Export filtered roster to CSV"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>

          <Link
            to="/teacher/student-register"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/5 px-3 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors"
          >
            Full Registration Form
          </Link>

          <button
            type="button"
            onClick={() => openRegisterModal()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground hover:bg-primary/90 shadow-xs cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" /> Quick Register
          </button>
        </div>
      </div>

      {studentsError && !students.length && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-4 flex items-center justify-between gap-3">
          <p className="text-xs font-medium text-red-700 dark:text-red-300">
            {studentsError}
          </p>
          <button
            type="button"
            onClick={() => syncAll({ silent: false, bustCache: true })}
            className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {isInitialLoading ? (
        <StudentsSkeleton />
      ) : (
        <>
          {/* Dynamic KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  Enrolled Students
                </span>
                <div className="rounded-lg bg-primary/10 p-2 text-primary">
                  <Users className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2.5">
                <h3 className="text-2xl font-extrabold text-foreground">{kpis.total}</h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Across {modules.length} assigned class{modules.length === 1 ? "" : "es"}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  At-Risk Warnings
                </span>
                <div className="rounded-lg bg-[color:var(--risk-high)]/10 p-2 text-[color:var(--risk-high)]">
                  <ShieldAlert className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2.5">
                <h3 className="text-2xl font-extrabold text-[color:var(--risk-high)]">
                  {kpis.highRisk} High
                </h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {kpis.mediumRisk} Medium risk flagged
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  Avg Attendance
                </span>
                <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-600 dark:text-emerald-400">
                  <Clock className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2.5">
                <h3 className="text-2xl font-extrabold text-foreground">
                  {kpis.avgAttendance}%
                </h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {attendanceMin != null
                    ? `Target threshold: ${attendanceMin}%`
                    : "Live attendance mean"}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  Avg Marks Score
                </span>
                <div className="rounded-lg bg-blue-500/10 p-2 text-blue-600 dark:text-blue-400">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2.5">
                <h3 className="text-2xl font-extrabold text-foreground">{kpis.avgGrade}%</h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {gpaMin != null ? `Warning below ${gpaMin}%` : "Live marks average"}
                </p>
              </div>
            </div>
          </div>

          {/* Filters & View Toggle */}
          <div className="bg-card p-4 rounded-xl border border-border space-y-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search by student, reg no, parent name, phone, or email..."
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
                    value={courseFilter}
                    onChange={(e) => setCourseFilter(e.target.value)}
                    className="rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                  >
                    <option value="all">All My Classes ({modules.length})</option>
                    {modules.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.code} — {m.name} ({m.level})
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
                  <option value="High">High Risk ({kpis.highRisk})</option>
                  <option value="Medium">Medium Risk ({kpis.mediumRisk})</option>
                  <option value="Low">Low Risk</option>
                </select>

                <div className="inline-flex rounded-lg border border-border bg-background p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setViewMode("grouped")}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-semibold cursor-pointer ${
                      viewMode === "grouped"
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" /> Class by Class
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("table")}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-semibold cursor-pointer ${
                      viewMode === "table"
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <List className="h-3.5 w-3.5" /> All Table
                  </button>
                </div>
              </div>
            </div>

            {modules.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60">
                <button
                  type="button"
                  onClick={() => setCourseFilter("all")}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                    courseFilter === "all"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  All Classes ({students.length})
                </button>
                {modules.map((m) => {
                  const count = students.filter((s) =>
                    studentBelongsToModule(s, m.id)
                  ).length;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setCourseFilter(m.id)}
                      className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                        courseFilter === m.id
                          ? "bg-secondary text-secondary-foreground"
                          : "bg-muted text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {m.code} &bull; {m.level} ({count})
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Main Content: Class-by-Class Grouped View OR Flat Table */}
          {viewMode === "grouped" ? (
            classSections.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center space-y-2">
                <BookOpen className="h-8 w-8 mx-auto text-muted-foreground/60" />
                <p className="text-sm font-bold text-foreground">
                  No classes assigned yet
                </p>
                <p className="text-xs text-muted-foreground">
                  Create a class under My Classes first, then register learners into it.
                </p>
                <div className="pt-2">
                  <Link
                    to="/teacher/my-classes"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:bg-primary/90"
                  >
                    Go to My Classes
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {classSections.map(({ module: mod, students: classStudents }) => (
                  <div
                    key={mod.id}
                    className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
                  >
                    <div className="bg-primary/5 border-b border-border px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
                          <BookOpen className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-extrabold text-primary bg-primary/10 px-2 py-0.5 rounded">
                              {mod.code}
                            </span>
                            <h2 className="text-sm font-extrabold text-foreground">
                              {mod.name}
                            </h2>
                            <span className="rounded-full bg-secondary/15 px-2.5 py-0.5 text-[10px] font-bold text-secondary">
                              {mod.level}
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {mod.department} &bull; {mod.semester} &bull;{" "}
                            <strong className="text-foreground">
                              {classStudents.length}
                            </strong>{" "}
                            student{classStudents.length === 1 ? "" : "s"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Link
                          to={`/teacher/my-classes/${mod.id}`}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-3 text-[11px] font-semibold text-foreground hover:bg-muted"
                        >
                          Open Class
                        </Link>
                        <button
                          type="button"
                          onClick={() => openRegisterModal(mod.id)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-secondary px-3 text-[11px] font-bold text-secondary-foreground hover:bg-secondary/90 cursor-pointer"
                        >
                          <UserPlus className="h-3.5 w-3.5" /> Add Student to {mod.code}
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-border text-xs">
                        <thead className="bg-muted/30">
                          <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                            <th className="px-4 py-2.5 font-semibold">Student</th>
                            <th className="px-4 py-2.5 text-center font-semibold">
                              Attendance
                            </th>
                            <th className="px-4 py-2.5 text-center font-semibold">
                              Academic Progress
                            </th>
                            <th className="px-4 py-2.5 text-center font-semibold">
                              Early Warning
                            </th>
                            <th className="px-4 py-2.5 text-right font-semibold">
                              Support &amp; Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border bg-card">
                          {classStudents.length === 0 ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="px-4 py-8 text-center text-muted-foreground"
                              >
                                No students matched in {mod.code}. Click &ldquo;Add Student to{" "}
                                {mod.code}&rdquo; above to enroll a learner.
                              </td>
                            </tr>
                          ) : (
                            classStudents.map((s) => renderStudentRow(s, mod.id))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-border text-xs">
                  <thead className="bg-muted/30">
                    <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                      <th className="px-4 py-3 font-semibold">Student</th>
                      <th className="px-4 py-3 font-semibold">Subject &amp; Class</th>
                      <th className="px-4 py-3 text-center font-semibold">Attendance</th>
                      <th className="px-4 py-3 text-center font-semibold">
                        Academic Progress
                      </th>
                      <th className="px-4 py-3 text-center font-semibold">
                        Early Warning
                      </th>
                      <th className="px-4 py-3 text-right font-semibold">
                        Support &amp; Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border bg-card">
                    {filteredStudents.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-10 text-center text-muted-foreground"
                        >
                          No students matched your filter criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredStudents.map((s) => renderStudentRow(s, null))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Quick Register Student Modal */}
      {isRegisterOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-primary text-primary-foreground px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Users className="h-5 w-5" />
                <div>
                  <h2 className="text-base font-bold">Quick Register Student</h2>
                  <p className="text-[11px] opacity-90">
                    Saves directly to database with auto Reg No &amp; dual-parent alert contacts
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsRegisterOpen(false)}
                className="rounded-lg p-1 hover:bg-white/15 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleRegisterSubmit}
              className="p-6 space-y-4 max-h-[82vh] overflow-y-auto"
            >
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Student Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Keza Aline"
                    value={registerForm.name}
                    onChange={(e) =>
                      setRegisterForm({ ...registerForm, name: e.target.value })
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Student Email *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="e.g. keza.aline@student.gsnyagatare.rw"
                    value={registerForm.email}
                    onChange={(e) =>
                      setRegisterForm({ ...registerForm, email: e.target.value })
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Reg Number
                  </label>
                  <input
                    type="text"
                    placeholder="Auto (GSN-...)"
                    value={registerForm.regNo}
                    onChange={(e) =>
                      setRegisterForm({ ...registerForm, regNo: e.target.value })
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Assign to Class *
                  </label>
                  <select
                    required
                    value={registerForm.moduleId}
                    onChange={(e) => handleModuleSelectChange(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    {modules.length === 0 ? (
                      <option value="">No classes assigned</option>
                    ) : (
                      modules.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.code} — {m.name} ({m.level})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Class Level
                  </label>
                  <select
                    value={registerForm.level}
                    onChange={(e) =>
                      setRegisterForm({ ...registerForm, level: e.target.value })
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    {availableLevels.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-secondary">
                    Parents Contacts (SMS &amp; Email Alerts)
                  </span>
                  <Link
                    to="/teacher/student-register"
                    onClick={() => setIsRegisterOpen(false)}
                    className="text-[11px] font-semibold text-primary hover:underline"
                  >
                    Need DOB / District / Village? &rarr;
                  </Link>
                </div>

                <div className="grid sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    placeholder="Father's Name"
                    value={registerForm.fatherName}
                    onChange={(e) =>
                      setRegisterForm({ ...registerForm, fatherName: e.target.value })
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                  <input
                    type="tel"
                    placeholder="Father's Phone (+250...)"
                    value={registerForm.fatherPhone}
                    onChange={(e) =>
                      setRegisterForm({ ...registerForm, fatherPhone: e.target.value })
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                  <input
                    type="email"
                    placeholder="Father's Email"
                    value={registerForm.fatherEmail}
                    onChange={(e) =>
                      setRegisterForm({ ...registerForm, fatherEmail: e.target.value })
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="grid sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    placeholder="Mother's Name"
                    value={registerForm.motherName}
                    onChange={(e) =>
                      setRegisterForm({ ...registerForm, motherName: e.target.value })
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                  <input
                    type="tel"
                    placeholder="Mother's Phone (+250...)"
                    value={registerForm.motherPhone}
                    onChange={(e) =>
                      setRegisterForm({ ...registerForm, motherPhone: e.target.value })
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                  <input
                    type="email"
                    placeholder="Mother's Email"
                    value={registerForm.motherEmail}
                    onChange={(e) =>
                      setRegisterForm({ ...registerForm, motherEmail: e.target.value })
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  disabled={registering}
                  onClick={() => setIsRegisterOpen(false)}
                  className="rounded-lg border border-border px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-accent cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={registering || modules.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-5 py-2 text-xs font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 cursor-pointer"
                >
                  {registering && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {registering ? "Saving..." : "Save Student"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Support / Follow-Up / Parent Call Modal */}
      {supportModalStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  Record Follow-Up for {supportModalStudent.name}
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  Logs intervention &amp; alerts linked father/mother SMS and email contacts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSupportModalStudent(null)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSupportSubmit} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">
                  Follow-Up Category
                </label>
                <select
                  value={supportForm.type}
                  onChange={(e) =>
                    setSupportForm({ ...supportForm, type: e.target.value })
                  }
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  <option value="Academic Support & Guidance">
                    Academic Support &amp; Guidance
                  </option>
                  <option value="Parent Phone Call">Parent Phone Call</option>
                  <option value="Parent-Teacher Meeting">
                    Parent-Teacher Meeting
                  </option>
                  <option value="Counseling Referral">Counseling Referral</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">
                  Activity Notes *
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="Describe tutoring plan, academic guidance given, or parent conversation outcome..."
                  value={supportForm.note}
                  onChange={(e) =>
                    setSupportForm({ ...supportForm, note: e.target.value })
                  }
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground resize-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={submittingSupport}
                  onClick={() => setSupportModalStudent(null)}
                  className="rounded-md border border-border px-4 py-2 text-xs font-semibold text-muted-foreground cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingSupport}
                  className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-60 cursor-pointer"
                >
                  {submittingSupport && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {submittingSupport ? "Saving..." : "Save Activity"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
