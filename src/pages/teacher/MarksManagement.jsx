import { useState, useEffect, useMemo, useCallback } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  Search,
  Save,
  AlertTriangle,
  CheckCircle2,
  GraduationCap,
  Award,
  TrendingUp,
  RefreshCw,
  Wifi,
  WifiOff,
  Download,
  Loader2,
  BookOpen,
} from "lucide-react";
import { useModuleStore } from "@/stores/moduleStore";
import { useAuthStore } from "@/stores/authStore";
import { studentAPI, settingsAPI } from "@/lib/api";
import { socket } from "@/lib/socket";
import { toast } from "sonner";

const CACHE_TTL_MS = 60 * 1000;

const getCacheKey = (uid, modId) => `GSN_marks_cache_${uid || "anon"}_${modId || "none"}`;

const readMarksCache = (uid, modId) => {
  if (!modId) return null;
  try {
    const raw = sessionStorage.getItem(getCacheKey(uid, modId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.ts !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
};

const writeMarksCache = (uid, modId, students, thresholds) => {
  if (!modId) return;
  try {
    sessionStorage.setItem(
      getCacheKey(uid, modId),
      JSON.stringify({
        ts: Date.now(),
        students,
        thresholds,
      })
    );
  } catch {
    // ignore storage quota errors
  }
};

const clearMarksCache = (uid, modId) => {
  try {
    if (modId) {
      sessionStorage.removeItem(getCacheKey(uid, modId));
    } else {
      for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
        const key = sessionStorage.key(i);
        if (key && key.startsWith(`GSN_marks_cache_${uid || "anon"}_`)) {
          sessionStorage.removeItem(key);
        }
      }
    }
  } catch {
    // ignore storage access errors
  }
};

const MarksSkeleton = () => (
  <div className="space-y-6 animate-pulse">
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
      {[0, 1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-100 dark:border-slate-700 shadow-sm space-y-3"
        >
          <div className="h-3.5 w-28 rounded bg-slate-200 dark:bg-slate-700" />
          <div className="h-8 w-20 rounded bg-slate-200 dark:bg-slate-700" />
        </div>
      ))}
    </div>
    <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm overflow-hidden">
      <div className="p-4 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
        <div className="h-9 w-72 rounded-xl bg-slate-200 dark:bg-slate-700" />
        <div className="h-6 w-40 rounded-lg bg-slate-200 dark:bg-slate-700" />
      </div>
      <div className="p-6 space-y-4">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="grid grid-cols-6 gap-4 items-center">
            <div className="col-span-2 flex items-center gap-3">
              <div className="h-9 w-9 rounded-full bg-slate-200 dark:bg-slate-700" />
              <div className="space-y-1.5 flex-1">
                <div className="h-4 w-36 rounded bg-slate-200 dark:bg-slate-700" />
                <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-700" />
              </div>
            </div>
            <div className="h-8 rounded-lg bg-slate-200 dark:bg-slate-700" />
            <div className="h-8 rounded-lg bg-slate-200 dark:bg-slate-700" />
            <div className="h-6 w-16 mx-auto rounded bg-slate-200 dark:bg-slate-700" />
            <div className="h-8 rounded-lg bg-slate-200 dark:bg-slate-700" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

export default function MarksManagement() {
  const { modules, loading: modulesLoading, fetchModules } = useModuleStore();
  const user = useAuthStore((s) => s.user);
  const uid = user?.id || "anon";

  const [searchParams, setSearchParams] = useSearchParams();
  const initialModuleId = searchParams.get("moduleId") || "";

  const [selectedModuleId, setSelectedModuleId] = useState(initialModuleId);
  const [students, setStudents] = useState([]);
  const [thresholds, setThresholds] = useState(null);
  const [dirtyIds, setDirtyIds] = useState(() => new Set());
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isConnected, setIsConnected] = useState(socket.connected);

  useEffect(() => {
    fetchModules();
  }, [fetchModules]);

  useEffect(() => {
    const onConnect = () => setIsConnected(true);
    const onDisconnect = () => setIsConnected(false);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
    };
  }, []);

  useEffect(() => {
    if (modules.length === 0) return;
    const exists = modules.some((m) => m.id === selectedModuleId);
    if (!selectedModuleId || !exists) {
      const firstId = modules[0].id;
      setSelectedModuleId(firstId);
      setSearchParams({ moduleId: firstId }, { replace: true });
    }
  }, [modules, selectedModuleId, setSearchParams]);

  const activeModuleObj = useMemo(
    () => modules.find((m) => m.id === selectedModuleId) || null,
    [modules, selectedModuleId]
  );

  const loadModuleData = useCallback(
    async (modId, { force = false, silent = false } = {}) => {
      if (!modId) {
        setStudents([]);
        setLoading(false);
        return;
      }

      const cached = !force ? readMarksCache(uid, modId) : null;
      const cacheFresh = cached && Date.now() - cached.ts < CACHE_TTL_MS;

      if (cached) {
        setStudents(Array.isArray(cached.students) ? cached.students : []);
        if (cached.thresholds) setThresholds(cached.thresholds);
        setLoading(false);
        if (cacheFresh) return;
      } else if (!silent) {
        setLoading(true);
      }

      if (silent || cached) setRefreshing(true);

      try {
        const [stuRes, setRes] = await Promise.all([
          studentAPI.getAll({ moduleId: modId }),
          settingsAPI.get().catch(() => null),
        ]);

        const fetchedStudents = stuRes?.success && Array.isArray(stuRes.students)
          ? stuRes.students.map((s) => ({
              ...s,
              cat: Number(s.cat ?? 0),
              exam: Number(s.exam ?? 0),
              attendance: Number(s.attendance ?? 0),
              discipline: s.discipline || "Excellent",
            }))
          : [];

        const fetchedThresholds =
          setRes?.success && setRes.settings
            ? {
                attendanceLimit: Number(setRes.settings.attendanceLimit),
                gpaWarningLimit: Number(setRes.settings.gpaWarningLimit),
              }
            : null;

        setStudents(fetchedStudents);
        if (fetchedThresholds) setThresholds(fetchedThresholds);
        setDirtyIds(new Set());
        writeMarksCache(uid, modId, fetchedStudents, fetchedThresholds);
      } catch (err) {
        if (!cached) {
          toast.error(err?.response?.data?.message || "Failed to load class marks from database");
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [uid]
  );

  useEffect(() => {
    if (!selectedModuleId) {
      if (!modulesLoading && modules.length === 0) {
        setLoading(false);
      }
      return;
    }
    loadModuleData(selectedModuleId);
  }, [selectedModuleId, modulesLoading, modules.length, loadModuleData]);

  useEffect(() => {
    const handleDbChange = (e) => {
      const eventType = e?.detail?.type;
      if (
        eventType === "student_change" ||
        eventType === "module_change" ||
        eventType === "settings_change" ||
        eventType === "attendance_change"
      ) {
        clearMarksCache(uid);
        fetchModules({ force: true });
        if (selectedModuleId) {
          loadModuleData(selectedModuleId, { force: true, silent: true });
        }
      }
    };
    window.addEventListener("GSN_db_change", handleDbChange);
    return () => window.removeEventListener("GSN_db_change", handleDbChange);
  }, [uid, selectedModuleId, fetchModules, loadModuleData]);

  const handleModuleChange = (id) => {
    setSelectedModuleId(id);
    setDirtyIds(new Set());
    setSearchParams({ moduleId: id });
  };

  const maxCat = Number(activeModuleObj?.maxCat ?? 40);
  const maxExam = Number(activeModuleObj?.maxExam ?? 60);
  const totalMaxPossible = maxCat + maxExam;

  const getPercentage = useCallback(
    (s) => {
      const rawTotal = Number(s.cat || 0) + Number(s.exam || 0);
      if (totalMaxPossible <= 0) return 0;
      return Math.round((rawTotal / totalMaxPossible) * 100);
    },
    [totalMaxPossible]
  );

  const handleMarkChange = (id, field, val) => {
    const parsed = Number(val);
    const numVal = Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
    const clamped =
      field === "cat"
        ? Math.min(numVal, maxCat)
        : field === "exam"
          ? Math.min(numVal, maxExam)
          : numVal;

    setStudents((prev) =>
      prev.map((s) => (s.id === id ? { ...s, [field]: clamped } : s))
    );
    setDirtyIds((prev) => new Set(prev).add(id));
  };

  const handleDisciplineChange = (id, val) => {
    setStudents((prev) =>
      prev.map((s) => (s.id === id ? { ...s, discipline: val } : s))
    );
    setDirtyIds((prev) => new Set(prev).add(id));
  };

  const handleSaveMarks = async () => {
    const targets =
      dirtyIds.size > 0
        ? students.filter((s) => dirtyIds.has(s.id))
        : students;

    if (targets.length === 0) {
      toast.info("No students loaded in this class to save.");
      return;
    }

    setSaving(true);
    const toastId = toast.loading(
      `Saving marks for ${targets.length} student${targets.length === 1 ? "" : "s"}...`
    );

    try {
      const results = await Promise.all(
        targets.map((s) => {
          const pct = getPercentage(s);
          return studentAPI.update(s.id, {
            cat: Number(s.cat || 0),
            exam: Number(s.exam || 0),
            discipline: s.discipline || "Excellent",
            attendance: Number(s.attendance ?? 0),
            avgGrade: pct,
          });
        })
      );

      const updatedById = new Map();
      results.forEach((res) => {
        if (res?.success && res.student?.id) {
          updatedById.set(res.student.id, res.student);
        }
      });

      setStudents((prev) => {
        const next = prev.map((s) => {
          const updated = updatedById.get(s.id);
          return updated
            ? {
                ...s,
                ...updated,
                cat: Number(updated.cat ?? s.cat ?? 0),
                exam: Number(updated.exam ?? s.exam ?? 0),
                attendance: Number(updated.attendance ?? s.attendance ?? 0),
              }
            : s;
        });
        writeMarksCache(uid, selectedModuleId, next, thresholds);
        return next;
      });

      setDirtyIds(new Set());
      toast.success(
        `Saved ${targets.length} record${targets.length === 1 ? "" : "s"} for ${activeModuleObj?.code || "class"}`,
        { id: toastId }
      );
    } catch (err) {
      toast.error(
        err?.response?.data?.message || "Failed to save marks to database",
        { id: toastId }
      );
    } finally {
      setSaving(false);
    }
  };

  const getRiskStatus = useCallback(
    (s) => {
      const pct = getPercentage(s);
      const gpaLimit = thresholds?.gpaWarningLimit;
      const attLimit = thresholds?.attendanceLimit;

      if (gpaLimit == null || attLimit == null) {
        return {
          status: s.riskLevel || "Low",
          color:
            s.riskLevel === "High"
              ? "text-red-600 dark:text-red-400"
              : s.riskLevel === "Medium"
                ? "text-amber-600 dark:text-amber-400"
                : "text-emerald-600 dark:text-emerald-400",
        };
      }

      if (pct < gpaLimit || Number(s.attendance) < attLimit || s.discipline === "Poor") {
        return { status: "High", color: "text-red-600 dark:text-red-400" };
      }
      if (
        s.discipline === "Fair" ||
        pct < gpaLimit + 10 ||
        Number(s.attendance) < attLimit + 10
      ) {
        return { status: "Medium", color: "text-amber-600 dark:text-amber-400" };
      }
      return { status: "Low", color: "text-emerald-600 dark:text-emerald-400" };
    },
    [getPercentage, thresholds]
  );

  const handleExportCsv = () => {
    if (filteredStudents.length === 0) {
      toast.error("No student records to export");
      return;
    }
    const headers = [
      "Reg No",
      "Student Name",
      "Email",
      `CAT (/${maxCat})`,
      `Exam (/${maxExam})`,
      `Total (/${totalMaxPossible})`,
      "Percentage (%)",
      "Attendance (%)",
      "Discipline",
      "Risk Status",
    ];
    const escapeCell = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const rows = filteredStudents.map((s) => {
      const rawTotal = Number(s.cat || 0) + Number(s.exam || 0);
      const pct = getPercentage(s);
      const risk = getRiskStatus(s).status;
      return [
        s.regNo || s.id,
        s.name,
        s.email || "",
        Number(s.cat || 0),
        Number(s.exam || 0),
        rawTotal,
        pct,
        Number(s.attendance ?? 0),
        s.discipline || "Excellent",
        risk,
      ]
        .map(escapeCell)
        .join(",");
    });

    const csv = [headers.map(escapeCell).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${activeModuleObj?.code || "class"}-marks.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredStudents.length} marks rows to CSV`);
  };

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.name?.toLowerCase().includes(q) ||
        s.regNo?.toLowerCase().includes(q) ||
        s.email?.toLowerCase().includes(q)
    );
  }, [students, search]);

  const stats = useMemo(() => {
    const count = students.length;
    if (count === 0) {
      return { classAvg: 0, highest: 0, failing: 0, total: 0 };
    }
    const gpaLimit = thresholds?.gpaWarningLimit ?? 50;
    const percentages = students.map((s) => getPercentage(s));
    const classAvg = Math.round(
      percentages.reduce((acc, p) => acc + p, 0) / count
    );
    const highest = Math.max(...percentages);
    const failing = percentages.filter((p) => p < gpaLimit).length;
    return { classAvg, highest, failing, total: count };
  }, [students, thresholds, getPercentage]);

  const passMarkPct = thresholds?.gpaWarningLimit ?? 50;
  const highPerfPct = Math.min(95, passMarkPct + 25);

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header & Class Picker */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Assessment &amp; Marks Entry
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                isConnected
                  ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                  : "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
              }`}
              title={isConnected ? "Socket.io connected" : "Socket.io disconnected"}
            >
              {isConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {isConnected ? "Live Sync" : "Offline"}
            </span>
          </div>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Update CAT, Final Exam scores &amp; Conduct for{" "}
            {activeModuleObj ? (
              <>
                <span className="font-semibold text-blue-600 dark:text-blue-400">
                  {activeModuleObj.code} - {activeModuleObj.name}
                </span>
                {" "}({totalMaxPossible}-point scale)
              </>
            ) : (
              "your assigned class"
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-900 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <GraduationCap className="w-4 h-4 text-slate-400 ml-2" />
            <select
              aria-label="Select module"
              value={selectedModuleId}
              onChange={(e) => handleModuleChange(e.target.value)}
              disabled={modules.length === 0}
              className="bg-transparent text-sm font-semibold text-slate-800 dark:text-slate-200 pr-4 py-1 outline-none cursor-pointer disabled:opacity-50"
            >
              {modules.length === 0 ? (
                <option value="">No classes assigned</option>
              ) : (
                modules.map((m) => (
                  <option key={m.id} value={m.id} className="dark:bg-slate-800">
                    {m.code} — {m.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <button
            type="button"
            onClick={() =>
              loadModuleData(selectedModuleId, { force: true, silent: true })
            }
            disabled={!selectedModuleId || refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors disabled:opacity-50"
            title="Force refresh from database"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredStudents.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors disabled:opacity-50"
            title="Export marks table to CSV"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>
      </div>

      {loading ? (
        <MarksSkeleton />
      ) : modules.length === 0 ? (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 p-12 text-center shadow-sm">
          <BookOpen className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-800 dark:text-white">
            No Classes Assigned
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 mb-4">
            Create or select a module in My Classes before entering student marks.
          </p>
          <Link
            to="/teacher/my-classes"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
          >
            Go to My Classes
          </Link>
        </div>
      ) : (
        <>
          {/* Analytics Summary Bar */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-100 dark:border-slate-700 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Class Average
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
                  {stats.classAvg}%
                </p>
              </div>
              <div className="w-10 h-10 rounded-full bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-100 dark:border-slate-700 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Highest Score
                </p>
                <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {stats.highest}%
                </p>
              </div>
              <div className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-900/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <Award className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-100 dark:border-slate-700 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Below {passMarkPct}% Threshold
                </p>
                <p className="text-2xl font-bold text-red-600 dark:text-red-400 mt-0.5">
                  {stats.failing} Students
                </p>
              </div>
              <div className="w-10 h-10 rounded-full bg-red-50 dark:bg-red-900/30 flex items-center justify-center text-red-600 dark:text-red-400">
                <AlertTriangle className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-100 dark:border-slate-700 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Enrolled Roster
                </p>
                <p className="text-2xl font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                  {stats.total} Students
                </p>
              </div>
              <div className="w-10 h-10 rounded-full bg-purple-50 dark:bg-purple-900/30 flex items-center justify-center text-purple-600 dark:text-purple-400">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Search & Grading Table */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search by student name, Reg No, or email..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Max CAT: <strong className="text-slate-700 dark:text-slate-300">{maxCat}</strong>
                </span>
                <span>•</span>
                <span>
                  Max Exam: <strong className="text-slate-700 dark:text-slate-300">{maxExam}</strong>
                </span>
                {thresholds && (
                  <>
                    <span>•</span>
                    <span>
                      Pass:{" "}
                      <strong className="text-slate-700 dark:text-slate-300">
                        {thresholds.gpaWarningLimit}%
                      </strong>
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-700 text-xs uppercase text-slate-500 dark:text-slate-400 font-semibold">
                    <th className="py-3.5 px-6">Student</th>
                    <th className="py-3.5 px-4 text-center">CAT Score (/{maxCat})</th>
                    <th className="py-3.5 px-4 text-center">Final Exam (/{maxExam})</th>
                    <th className="py-3.5 px-4 text-center">Total (/{totalMaxPossible})</th>
                    <th className="py-3.5 px-4 text-center">Discipline</th>
                    <th className="py-3.5 px-6 text-right">Risk Indicator</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 text-sm">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-10 text-center text-slate-500 dark:text-slate-400"
                      >
                        {students.length === 0
                          ? "No students enrolled in this class yet."
                          : "No students found matching your search."}
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((s) => {
                      const rawTotal = Number(s.cat || 0) + Number(s.exam || 0);
                      const pct = getPercentage(s);
                      const risk = getRiskStatus(s);
                      const isDirty = dirtyIds.has(s.id);

                      return (
                        <tr
                          key={s.id}
                          className={`transition-colors ${
                            isDirty
                              ? "bg-blue-50/40 dark:bg-blue-950/20"
                              : "hover:bg-slate-50/80 dark:hover:bg-slate-800/60"
                          }`}
                        >
                          <td className="py-3.5 px-6">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 text-white font-bold flex items-center justify-center text-xs shadow-sm">
                                {s.name
                                  ?.split(" ")
                                  .map((n) => n[0])
                                  .join("")
                                  .slice(0, 2) || "ST"}
                              </div>
                              <div>
                                <Link
                                  to={`/teacher/student-performance/${s.id}`}
                                  className="font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                                >
                                  {s.name}
                                </Link>
                                <div className="text-xs text-slate-400">
                                  {s.regNo ? `${s.regNo} • ` : ""}
                                  {s.attendance}% Att.
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <input
                              type="number"
                              min={0}
                              max={maxCat}
                              value={s.cat ?? 0}
                              onChange={(e) => handleMarkChange(s.id, "cat", e.target.value)}
                              className="w-20 text-center py-1.5 px-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <input
                              type="number"
                              min={0}
                              max={maxExam}
                              value={s.exam ?? 0}
                              onChange={(e) => handleMarkChange(s.id, "exam", e.target.value)}
                              className="w-20 text-center py-1.5 px-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <div className="inline-flex items-center gap-1.5">
                              <span
                                className={`text-base font-extrabold font-mono ${
                                  pct < passMarkPct
                                    ? "text-red-600 dark:text-red-400"
                                    : pct >= highPerfPct
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : "text-slate-900 dark:text-white"
                                }`}
                              >
                                {rawTotal}
                              </span>
                              <span className="text-xs text-slate-400">({pct}%)</span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <select
                              value={s.discipline || "Excellent"}
                              onChange={(e) =>
                                handleDisciplineChange(s.id, e.target.value)
                              }
                              className={`text-xs font-semibold px-2.5 py-1.5 rounded-lg border outline-none cursor-pointer ${
                                s.discipline === "Poor"
                                  ? "bg-red-50 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800"
                                  : s.discipline === "Fair"
                                    ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800"
                                    : "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700"
                              }`}
                            >
                              <option value="Excellent">Excellent</option>
                              <option value="Good">Good</option>
                              <option value="Fair">Fair</option>
                              <option value="Poor">Poor</option>
                            </select>
                          </td>

                          <td className="py-3.5 px-6 text-right">
                            <span
                              className={`inline-flex items-center gap-1.5 font-semibold text-xs ${risk.color}`}
                            >
                              {risk.status === "High" && (
                                <AlertTriangle className="w-3.5 h-3.5" />
                              )}
                              {risk.status} Risk
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {dirtyIds.size > 0
                  ? `${dirtyIds.size} unsaved change${dirtyIds.size === 1 ? "" : "s"} pending • Saving recalculates risk & triggers dual-parent SMS/email alerts automatically.`
                  : "Changes trigger real-time Socket.io sync & dual-parent SMS/email alerts for Medium/High risk."}
              </div>
              <button
                type="button"
                onClick={handleSaveMarks}
                disabled={saving || students.length === 0}
                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-2.5 px-6 rounded-xl shadow-md shadow-blue-500/20 transition-all cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                {saving
                  ? "Saving..."
                  : dirtyIds.size > 0
                    ? `Save ${dirtyIds.size} Updated Record${dirtyIds.size === 1 ? "" : "s"}`
                    : "Save Academic Records"}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
