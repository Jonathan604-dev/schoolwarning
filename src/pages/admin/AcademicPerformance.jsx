import { useEffect, useState, useMemo, useCallback } from "react";
import {
  TrendingUp,
  Search,
  RefreshCw,
  Wifi,
  WifiOff,
  Download,
  Award,
  BookOpen,
  AlertTriangle,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useStudentStore } from "@/stores/studentStore";
import { useModuleStore } from "@/stores/moduleStore";
import { useAuthStore } from "@/stores/authStore";
import { settingsAPI } from "@/lib/api";
import { socket } from "@/lib/socket";

function PerformanceSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-xl border border-border bg-card p-4 space-y-2.5">
            <div className="h-3 w-28 rounded bg-muted" />
            <div className="h-7 w-16 rounded bg-muted" />
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-border bg-card p-5 space-y-3">
        {[0, 1, 2, 3, 4].map((r) => (
          <div key={r} className="grid grid-cols-6 gap-4 py-2">
            <div className="h-4 col-span-2 rounded bg-muted" />
            <div className="h-4 rounded bg-muted" />
            <div className="h-4 rounded bg-muted" />
            <div className="h-4 rounded bg-muted" />
            <div className="h-4 rounded bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AdminAcademicPerformance() {
  const user = useAuthStore((s) => s.user);
  const uid = user?.id || "anon";
  const settingsKey = `GSN_settings_cache_${uid}`;

  const {
    students,
    loading: studentsLoading,
    refreshing: studentsRefreshing,
    fetchStudents,
  } = useStudentStore();
  const {
    modules,
    loading: modulesLoading,
    refreshing: modulesRefreshing,
    fetchModules,
  } = useModuleStore();

  const [thresholds, setThresholds] = useState(() => {
    try {
      const raw = sessionStorage.getItem(settingsKey);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed?.value || null;
    } catch {
      return null;
    }
  });
  const [socketConnected, setSocketConnected] = useState(() => Boolean(socket.connected));
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");

  const loadSettings = useCallback(
    async ({ bustCache = false } = {}) => {
      if (bustCache) {
        try {
          sessionStorage.removeItem(settingsKey);
        } catch {
          // ignore
        }
      }
      try {
        const res = await settingsAPI.get();
        if (res?.success && res.settings) {
          const next = {
            attendanceLimit: Number(res.settings.attendanceLimit),
            gpaWarningLimit: Number(res.settings.gpaWarningLimit),
          };
          setThresholds(next);
          sessionStorage.setItem(settingsKey, JSON.stringify({ ts: Date.now(), value: next }));
        }
      } catch {
        // non-fatal
      }
    },
    [settingsKey]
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

  const moduleById = useMemo(() => {
    const m = new Map();
    modules.forEach((mod) => m.set(mod.id, mod));
    return m;
  }, [modules]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => {
        const matchesClass =
          classFilter === "all" ||
          s.moduleId === classFilter ||
          (Array.isArray(s.enrolledModuleIds) && s.enrolledModuleIds.includes(classFilter));
        const matchesSearch =
          !q ||
          s.name?.toLowerCase().includes(q) ||
          (s.regNo || "").toLowerCase().includes(q) ||
          (s.level || "").toLowerCase().includes(q);
        return matchesClass && matchesSearch;
      })
      .sort((a, b) => Number(b.avgGrade ?? 0) - Number(a.avgGrade ?? 0));
  }, [students, classFilter, search]);

  const stats = useMemo(() => {
    const total = filtered.length;
    if (total === 0) return { total: 0, avgGrade: 0, highest: 0, belowPass: 0 };
    const grades = filtered.map((s) => Number(s.avgGrade ?? 0));
    const passLimit = thresholds?.gpaWarningLimit ?? 60;
    return {
      total,
      avgGrade: Math.round(grades.reduce((a, b) => a + b, 0) / total),
      highest: Math.max(...grades),
      belowPass: grades.filter((g) => g < passLimit).length,
    };
  }, [filtered, thresholds]);

  const exportCsv = () => {
    if (filtered.length === 0) return;
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const headers = ["Reg No", "Student Name", "Class", "CAT", "Exam", "Average %", "Attendance %", "Risk Level"];
    const rows = filtered.map((s) => {
      const mod = moduleById.get(s.moduleId);
      return [
        s.regNo || s.id,
        s.name,
        mod ? `${mod.code} (${mod.level})` : s.level || "",
        s.cat ?? 0,
        s.exam ?? 0,
        s.avgGrade ?? 0,
        s.attendance ?? 0,
        s.riskLevel || "",
      ]
        .map(esc)
        .join(",");
    });
    const blob = new Blob([[headers.map(esc).join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "school-academic-performance.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filtered.length} student academic records.`);
  };

  const passLimit = thresholds?.gpaWarningLimit ?? 60;
  const isInitialLoading = (studentsLoading || modulesLoading) && students.length === 0;
  const isRefreshing = studentsRefreshing || modulesRefreshing;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              School Academic Performance
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                socketConnected
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                  : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
              }`}
            >
              {socketConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {socketConnected ? "Live Sync" : "Offline"}
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Live school-wide CAT, Examination, and overall academic averages across all classes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => syncAll({ silent: true, bustCache: true })}
            disabled={isRefreshing}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={filtered.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#059669]/90 cursor-pointer disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {isInitialLoading ? (
        <PerformanceSkeleton />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs flex items-center justify-between">
              <div>
                <div className="text-[11px] font-semibold uppercase text-muted-foreground">School Avg Score</div>
                <div className="text-2xl font-extrabold text-foreground mt-1">{stats.avgGrade}%</div>
              </div>
              <TrendingUp className="h-5 w-5 text-primary" />
            </div>
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs flex items-center justify-between">
              <div>
                <div className="text-[11px] font-semibold uppercase text-muted-foreground">Top Student Score</div>
                <div className="text-2xl font-extrabold text-emerald-600 mt-1">{stats.highest}%</div>
              </div>
              <Award className="h-5 w-5 text-emerald-600" />
            </div>
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs flex items-center justify-between">
              <div>
                <div className="text-[11px] font-semibold uppercase text-muted-foreground">Below {passLimit}% Pass Limit</div>
                <div className="text-2xl font-extrabold text-red-600 mt-1">{stats.belowPass}</div>
              </div>
              <AlertTriangle className="h-5 w-5 text-red-600" />
            </div>
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs flex items-center justify-between">
              <div>
                <div className="text-[11px] font-semibold uppercase text-muted-foreground">Active Classes</div>
                <div className="text-2xl font-extrabold text-foreground mt-1">{modules.length}</div>
              </div>
              <BookOpen className="h-5 w-5 text-primary" />
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-4 flex flex-col sm:flex-row gap-3 justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search student name, Reg No, or class level..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-8 text-xs text-foreground focus:border-primary focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="rounded-md border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground"
            >
              <option value="all">All Classes ({modules.length})</option>
              {modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} &mdash; {m.name} ({m.level})
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-border text-xs">
                <thead className="bg-muted/30">
                  <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                    <th className="px-4 py-3 font-semibold">#</th>
                    <th className="px-4 py-3 font-semibold">Student</th>
                    <th className="px-4 py-3 font-semibold">Class / Subject</th>
                    <th className="px-4 py-3 text-center font-semibold">CAT</th>
                    <th className="px-4 py-3 text-center font-semibold">Exam</th>
                    <th className="px-4 py-3 text-center font-semibold">Average</th>
                    <th className="px-4 py-3 text-center font-semibold">Attendance</th>
                    <th className="px-4 py-3 text-right font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-muted-foreground">
                        No academic records match your filters.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((s, idx) => {
                      const mod = moduleById.get(s.moduleId);
                      const below = Number(s.avgGrade ?? 0) < passLimit;
                      return (
                        <tr key={s.id} className="hover:bg-accent/20">
                          <td className="px-4 py-3 text-muted-foreground font-semibold">{idx + 1}</td>
                          <td className="px-4 py-3">
                            <Link
                              to={`/admin/students/${s.id}`}
                              className="font-bold text-foreground hover:text-primary hover:underline"
                            >
                              {s.name}
                            </Link>
                            <div className="text-[11px] font-mono text-muted-foreground">{s.regNo || s.id}</div>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {mod ? `${mod.code} — ${mod.name}` : s.courseName || "—"} ({s.level})
                          </td>
                          <td className="px-4 py-3 text-center font-mono">{s.cat ?? 0}</td>
                          <td className="px-4 py-3 text-center font-mono">{s.exam ?? 0}</td>
                          <td className={`px-4 py-3 text-center font-extrabold ${below ? "text-red-600" : "text-emerald-600"}`}>
                            {s.avgGrade ?? 0}%
                          </td>
                          <td className="px-4 py-3 text-center">{s.attendance ?? 0}%</td>
                          <td className="px-4 py-3 text-right">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                s.riskLevel === "High"
                                  ? "bg-[color:var(--risk-high)]/15 text-[color:var(--risk-high)]"
                                  : s.riskLevel === "Medium"
                                    ? "bg-[color:var(--risk-medium)]/15 text-[color:var(--risk-medium)]"
                                    : "bg-[color:var(--risk-low)]/15 text-[color:var(--risk-low)]"
                              }`}
                            >
                              {s.riskLevel} Risk
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
