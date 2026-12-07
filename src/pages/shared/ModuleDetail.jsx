import { useState, useEffect, useCallback, useMemo } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  BookOpen,
  Users,
  Calendar,
  Award,
  ShieldAlert,
  ArrowLeft,
  User,
  Eye,
  AlertTriangle,
  RefreshCw,
  Wifi,
  WifiOff,
  Search,
  ClipboardCheck,
  FileEdit,
  UserPlus,
  Download,
  Phone,
  Mail,
  MessageSquare,
  CheckCircle2,
  BarChart3,
} from "lucide-react";
import { toast } from "sonner";
import { moduleAPI } from "@/lib/api";
import { socket } from "@/lib/socket";
import { useAuthStore } from "@/stores/authStore";

const CACHE_TTL_MS = 60_000;

function getCacheKey(uid, id) {
  return `GSN_module_detail_${uid || "anon"}_${id}`;
}

function readCachedModule(uid, id) {
  try {
    const raw = sessionStorage.getItem(getCacheKey(uid, id));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Date.now() - parsed.ts > CACHE_TTL_MS) return null;
    return parsed.data || null;
  } catch {
    return null;
  }
}

function writeCachedModule(uid, id, data) {
  try {
    sessionStorage.setItem(getCacheKey(uid, id), JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // Ignore storage quota errors
  }
}

function csvCell(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function ModuleDetailSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Loading class details">
      <div className="flex items-center justify-between">
        <div className="h-8 w-36 rounded bg-muted" />
        <div className="h-6 w-48 rounded bg-muted" />
      </div>
      <div className="h-32 rounded-2xl border border-border bg-card p-6 space-y-3">
        <div className="h-5 w-28 rounded bg-muted" />
        <div className="h-7 w-64 rounded bg-muted" />
        <div className="h-4 w-80 rounded bg-muted" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 rounded-xl border border-border bg-card p-5 flex items-center gap-4">
            <div className="h-11 w-11 rounded-xl bg-muted shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-3 w-20 rounded bg-muted" />
              <div className="h-6 w-16 rounded bg-muted" />
            </div>
          </div>
        ))}
      </div>
      <div className="grid gap-6 md:grid-cols-3">
        <div className="h-72 rounded-xl border border-border bg-card p-5" />
        <div className="md:col-span-2 h-80 rounded-xl border border-border bg-card p-5" />
      </div>
    </div>
  );
}

export default function ModuleDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.user);
  const uid = currentUser?.id || currentUser?.email || "anon";
  const isTeacher = currentUser?.role === "teacher";

  const [moduleData, setModuleData] = useState(() => readCachedModule(uid, id));
  const [loading, setLoading] = useState(() => !readCachedModule(uid, id));
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [riskFilter, setRiskFilter] = useState("all");
  const [sortBy, setSortBy] = useState("name");
  const [socketConnected, setSocketConnected] = useState(() => Boolean(socket.connected));

  const loadModule = useCallback(
    async ({ silent = false, force = false } = {}) => {
      if (!id) return;
      if (!force) {
        const cached = readCachedModule(uid, id);
        if (cached) {
          setModuleData(cached);
          setLoading(false);
        }
      }
      if (silent || moduleData) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const res = await moduleAPI.getById(id);
        if (res?.success && res.module) {
          setModuleData(res.module);
          writeCachedModule(uid, id, res.module);
        }
      } catch (err) {
        if (!silent) {
          toast.error("Failed to load class details: " + err.message);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, uid]
  );

  useEffect(() => {
    loadModule();
  }, [loadModule]);

  useEffect(() => {
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    const onDbChange = () => {
      loadModule({ silent: true, force: true });
    };
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    window.addEventListener("GSN_db_change", onDbChange);
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      window.removeEventListener("GSN_db_change", onDbChange);
    };
  }, [loadModule]);

  const enrolledStudents = useMemo(() => moduleData?.students || [], [moduleData]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = enrolledStudents.filter((st) => {
      if (riskFilter !== "all" && (st.riskLevel || "Low") !== riskFilter) return false;
      if (!q) return true;
      return (
        String(st.name || "").toLowerCase().includes(q) ||
        String(st.regNo || "").toLowerCase().includes(q) ||
        String(st.email || "").toLowerCase().includes(q) ||
        String(st.parentPhone || "").toLowerCase().includes(q)
      );
    });

    const riskWeight = { High: 3, Medium: 2, Low: 1 };
    return [...filtered].sort((a, b) => {
      if (sortBy === "attendance_asc") return Number(a.attendance || 0) - Number(b.attendance || 0);
      if (sortBy === "grade_asc") return Number(a.avgGrade || 0) - Number(b.avgGrade || 0);
      if (sortBy === "risk_desc") {
        return (riskWeight[b.riskLevel] || 1) - (riskWeight[a.riskLevel] || 1);
      }
      return String(a.name || "").localeCompare(String(b.name || ""));
    });
  }, [enrolledStudents, search, riskFilter, sortBy]);

  const handleExportRosterCsv = () => {
    if (!moduleData || filteredStudents.length === 0) {
      toast.info("No students in the current filter to export.");
      return;
    }
    const headers = [
      "Reg No",
      "Student Name",
      "Gender",
      "Parent Phone",
      "Attendance %",
      `CAT (/${moduleData.maxCat ?? 40})`,
      `Exam (/${moduleData.maxExam ?? 60})`,
      "Total Marks %",
      "Risk Level",
    ];
    const rows = filteredStudents.map((st) => [
      st.regNo || st.id,
      st.name,
      st.gender || "",
      st.parentPhone || "",
      st.attendanceRecorded === false ? "Not recorded" : st.attendance,
      st.marksRecorded === false ? "Not recorded" : st.cat ?? 0,
      st.marksRecorded === false ? "Not recorded" : st.exam ?? 0,
      st.marksRecorded === false ? "Not recorded" : st.avgGrade,
      st.riskLevel || "Low",
    ]);
    const csv = [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${moduleData.code || "class"}-roster.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredStudents.length} students from ${moduleData.code}.`);
  };

  if (loading && !moduleData) {
    return <ModuleDetailSkeleton />;
  }

  if (!moduleData) {
    return (
      <div className="flex h-[55vh] flex-col items-center justify-center gap-4 text-center">
        <AlertTriangle className="h-10 w-10 text-destructive" />
        <div>
          <h3 className="text-base font-bold text-foreground">Class Not Found</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            This class/subject may have been removed or is outside your access scope.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate(isTeacher ? "/teacher/my-classes" : "/admin/classes")}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Classes
        </button>
      </div>
    );
  }

  const attendanceRecordedCount =
    typeof moduleData.attendanceRecordedCount === "number"
      ? moduleData.attendanceRecordedCount
      : enrolledStudents.filter((s) => s.attendanceRecorded !== false).length;
  const marksRecordedCount =
    typeof moduleData.marksRecordedCount === "number"
      ? moduleData.marksRecordedCount
      : enrolledStudents.filter((s) => s.marksRecorded !== false).length;
  const riskDist = moduleData.riskDistribution || {
    high: enrolledStudents.filter((s) => s.riskLevel === "High").length,
    medium: enrolledStudents.filter((s) => s.riskLevel === "Medium").length,
    low: enrolledStudents.filter((s) => s.riskLevel !== "High" && s.riskLevel !== "Medium").length,
  };
  const genderBreakdown = moduleData.genderBreakdown || {
    male: enrolledStudents.filter((s) => ["m", "male"].includes(String(s.gender || "").toLowerCase())).length,
    female: enrolledStudents.filter((s) => ["f", "female"].includes(String(s.gender || "").toLowerCase())).length,
    other: 0,
  };
  const recentSessions = moduleData.recentSessions || [];
  const recentInterventions = moduleData.recentInterventions || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate(isTeacher ? "/teacher/my-classes" : "/admin/classes")}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Classes
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              socketConnected
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700"
                : "border-amber-500/30 bg-amber-500/10 text-amber-700"
            }`}
          >
            {socketConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {socketConnected ? "Live Sync" : "Offline"}
          </span>

          <button
            type="button"
            onClick={() => loadModule({ force: true, silent: true })}
            disabled={refreshing}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Main Banner */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between bg-primary/5 border border-primary/15 rounded-2xl p-6 shadow-sm">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <BookOpen className="h-6 w-6 text-primary" />
            <span className="text-sm font-bold font-mono text-primary uppercase tracking-wider">
              {moduleData.code}
            </span>
            {moduleData.level && (
              <span className="rounded-full bg-card border border-border px-2.5 py-0.5 text-[10px] font-bold uppercase text-foreground">
                {moduleData.level}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-bold text-foreground">{moduleData.name}</h1>
          <p className="text-xs text-muted-foreground">
            {moduleData.department || "General"}
            {moduleData.semester ? ` • ${moduleData.semester}` : ""}
            {moduleData.id ? ` • ID: ${moduleData.id}` : ""}
          </p>
        </div>

        {isTeacher && (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/teacher/attendance?moduleId=${encodeURIComponent(moduleData.id)}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-bold text-primary-foreground hover:bg-primary/90 shadow-xs"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Mark Attendance
            </Link>
            <Link
              to={`/teacher/enter-marks?moduleId=${encodeURIComponent(moduleData.id)}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-xs font-bold text-foreground hover:bg-muted shadow-xs"
            >
              <FileEdit className="h-3.5 w-3.5" />
              Enter Marks
            </Link>
            <Link
              to="/teacher/student-register"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-xs font-bold text-foreground hover:bg-muted shadow-xs"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Register Student
            </Link>
          </div>
        )}
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5 shadow-xs flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
              Students in Class
            </span>
            <span className="text-lg font-black text-foreground">{enrolledStudents.length} Students</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-xs flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary/10 text-secondary shrink-0">
            <Calendar className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
              Avg Attendance
            </span>
            <span className="text-lg font-black text-foreground">
              {attendanceRecordedCount > 0 ? `${moduleData.avgAttendance ?? 0}%` : "No roll-call yet"}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-xs flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <Award className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
              Avg Class Marks
            </span>
            <span className="text-lg font-black text-foreground">
              {marksRecordedCount > 0 ? `${moduleData.avgGrade ?? 0}%` : "No marks yet"}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-xs flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-500/10 text-red-600 shrink-0">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
              High Risk Flags
            </span>
            <span className="text-lg font-black text-red-600">{riskDist.high} Flags</span>
          </div>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Left Side: Assigned Teacher & Class Breakdown */}
        <div className="space-y-6 self-start">
          <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <User className="h-5 w-5 text-primary" />
              <h3 className="text-sm font-bold text-foreground">Assigned Teacher</h3>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary text-base font-extrabold shrink-0">
                {(moduleData.teacherName && moduleData.teacherName !== "Unassigned"
                  ? moduleData.teacherName[0]
                  : "U"
                ).toUpperCase()}
              </div>
              <div className="min-w-0">
                <h4 className="text-sm font-bold text-foreground leading-snug truncate">
                  {moduleData.teacherName || "Unassigned"}
                </h4>
                <span className="text-[10px] text-muted-foreground block mt-0.5 truncate">
                  G.S. Nyagatare &bull; {moduleData.department || "General"}
                </span>
              </div>
            </div>

            {(moduleData.teacherEmail || moduleData.teacherPhone) && (
              <div className="space-y-1.5 text-[11px] text-muted-foreground border-t border-border/60 pt-3">
                {moduleData.teacherEmail && (
                  <div className="flex items-center gap-2 truncate">
                    <Mail className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="truncate">{moduleData.teacherEmail}</span>
                  </div>
                )}
                {moduleData.teacherPhone && (
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>{moduleData.teacherPhone}</span>
                  </div>
                )}
              </div>
            )}

            <div className="border-t border-border/60 pt-4 space-y-2 text-xs text-muted-foreground">
              <p className="leading-relaxed">
                CAT Max: <strong className="text-foreground">{moduleData.maxCat ?? 40}</strong> &bull; Exam Max:{" "}
                <strong className="text-foreground">{moduleData.maxExam ?? 60}</strong>
              </p>
              <div className="flex items-center justify-between pt-1 text-[11px] font-semibold">
                <span>Roll-Call Coverage:</span>
                <span className="text-foreground">
                  {attendanceRecordedCount} / {enrolledStudents.length}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span>Assessment Coverage:</span>
                <span className="text-foreground">
                  {marksRecordedCount} / {enrolledStudents.length}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <BarChart3 className="h-5 w-5 text-primary" />
              <h3 className="text-sm font-bold text-foreground">Class Composition &amp; Risk</h3>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground font-medium">High Risk</span>
                <span className="font-bold text-[color:var(--risk-high)]">{riskDist.high}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground font-medium">Medium Risk</span>
                <span className="font-bold text-[color:var(--risk-medium)]">{riskDist.medium}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground font-medium">Low Risk</span>
                <span className="font-bold text-[color:var(--risk-low)]">{riskDist.low}</span>
              </div>
            </div>

            {(genderBreakdown.female > 0 || genderBreakdown.male > 0) && (
              <div className="border-t border-border/60 pt-3 space-y-1.5 text-xs">
                <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
                  Gender Distribution
                </span>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Female Learners</span>
                  <span className="font-bold text-foreground">{genderBreakdown.female}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Male Learners</span>
                  <span className="font-bold text-foreground">{genderBreakdown.male}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Enrolled Students Roster */}
        <div className="md:col-span-2 rounded-xl border border-border bg-card p-5 shadow-xs space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              <h3 className="text-sm font-bold text-foreground">
                Students in {moduleData.code} ({filteredStudents.length}
                {filteredStudents.length !== enrolledStudents.length ? ` of ${enrolledStudents.length}` : ""})
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Name, RegNo, phone..."
                  className="h-8 w-40 rounded-lg border border-border bg-background pl-8 pr-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
              <select
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value)}
                className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <option value="all">All Risk</option>
                <option value="High">High Risk</option>
                <option value="Medium">Medium Risk</option>
                <option value="Low">Low Risk</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <option value="name">Sort: Name A–Z</option>
                <option value="attendance_asc">Lowest Attendance</option>
                <option value="grade_asc">Lowest Marks</option>
                <option value="risk_desc">Highest Risk</option>
              </select>
              <button
                type="button"
                onClick={handleExportRosterCsv}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
                title="Export filtered class roster to CSV"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border text-xs">
              <thead className="bg-muted/30">
                <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                  <th className="px-3 py-2 font-semibold">Student</th>
                  <th className="px-3 py-2 text-center font-semibold">Attendance</th>
                  <th className="px-3 py-2 text-center font-semibold">Marks (CAT / Exam)</th>
                  <th className="px-3 py-2 text-center font-semibold">Risk Status</th>
                  <th className="px-3 py-2 text-right font-semibold">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-card">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">
                      {enrolledStudents.length === 0
                        ? "No students enrolled in this class yet."
                        : "No students match your current search or risk filter."}
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((st) => (
                    <tr key={st.id} className="hover:bg-accent/20 transition-colors">
                      <td className="px-3 py-3 font-semibold text-foreground">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-foreground">{st.name}</span>
                            {st.gender && (
                              <span className="rounded bg-muted px-1.5 py-0.2 text-[9px] font-bold uppercase text-muted-foreground">
                                {st.gender}
                              </span>
                            )}
                          </div>
                          <span className="block text-[10px] font-mono text-muted-foreground">
                            {st.regNo || st.id}
                            {st.email ? ` • ${st.email}` : st.parentPhone ? ` • ${st.parentPhone}` : ""}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center text-foreground font-semibold">
                        {st.attendanceRecorded === false ? (
                          <span className="text-[11px] font-normal text-muted-foreground">Not recorded</span>
                        ) : (
                          `${st.attendance}%`
                        )}
                      </td>
                      <td className="px-3 py-3 text-center text-foreground font-bold">
                        {st.marksRecorded === false ? (
                          <span className="text-[11px] font-normal text-muted-foreground">Not recorded</span>
                        ) : (
                          <div className="space-y-0.5">
                            <span className="block">{st.avgGrade}%</span>
                            <span className="block text-[10px] font-normal font-mono text-muted-foreground">
                              {st.cat ?? 0}/{moduleData.maxCat ?? 40} &bull; {st.exam ?? 0}/{moduleData.maxExam ?? 60}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                            st.riskLevel === "High"
                              ? "bg-[color:var(--risk-high)]/15 text-[color:var(--risk-high)]"
                              : st.riskLevel === "Medium"
                                ? "bg-[color:var(--risk-medium)]/20 text-[color:var(--risk-medium)]"
                                : "bg-[color:var(--risk-low)]/15 text-[color:var(--risk-low)]"
                          }`}
                        >
                          {st.riskLevel === "High" && <ShieldAlert className="h-2.5 w-2.5" />}
                          {st.riskLevel === "Medium" && <AlertTriangle className="h-2.5 w-2.5" />}
                          {st.riskLevel || "Low"}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              isTeacher
                                ? `/teacher/student-performance/${st.id}`
                                : `/admin/students/${st.id}`
                            )
                          }
                          className="p-1.5 rounded border border-border text-muted-foreground hover:text-primary cursor-pointer"
                          title="View Student Progress"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Bottom Grid: Recent Class Sessions & Recent Interventions */}
      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-primary" />
              <h3 className="text-sm font-bold text-foreground">Recent Roll-Call Sessions</h3>
            </div>
            <span className="text-xs text-muted-foreground font-semibold">
              {recentSessions.length} Recorded
            </span>
          </div>

          {recentSessions.length === 0 ? (
            <div className="text-center py-6 space-y-2">
              <p className="text-xs text-muted-foreground font-medium">
                No roll-call sessions recorded yet for {moduleData.code}.
              </p>
              {isTeacher && (
                <Link
                  to={`/teacher/attendance?moduleId=${encodeURIComponent(moduleData.id)}`}
                  className="inline-flex text-xs font-bold text-primary hover:underline"
                >
                  Record First Attendance Session
                </Link>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-border text-xs">
                <thead className="bg-muted/30">
                  <tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Session</th>
                    <th className="px-3 py-2 text-center">Present / Absent</th>
                    <th className="px-3 py-2 text-right">Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {recentSessions.map((sess, idx) => (
                    <tr key={sess.id || idx} className="hover:bg-accent/10">
                      <td className="px-3 py-2 font-mono text-muted-foreground">{sess.date || "-"}</td>
                      <td className="px-3 py-2 font-semibold text-foreground">{sess.sessionName}</td>
                      <td className="px-3 py-2 text-center text-muted-foreground">
                        <span className="text-emerald-700 font-semibold">{sess.present}P</span> /{" "}
                        <span className="text-red-600 font-semibold">{sess.absent}A</span>
                        {sess.late > 0 ? ` / ${sess.late}L` : ""}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-foreground">
                        {sess.attendanceRate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-primary" />
              <h3 className="text-sm font-bold text-foreground">Recent Class Interventions</h3>
            </div>
            <span className="text-xs text-muted-foreground font-semibold">
              {recentInterventions.length} Recent
            </span>
          </div>

          {recentInterventions.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-6 font-medium">
              No warning reviews or counseling interventions logged for {moduleData.code} yet.
            </p>
          ) : (
            <div className="space-y-3">
              {recentInterventions.map((inv, idx) => (
                <div
                  key={inv.id || idx}
                  className="rounded-lg border border-border/70 bg-muted/20 p-3 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      to={
                        isTeacher
                          ? `/teacher/student-performance/${inv.studentId}`
                          : `/admin/students/${inv.studentId}`
                      }
                      className="font-bold text-primary hover:underline truncate"
                    >
                      {inv.studentName || inv.studentId}
                    </Link>
                    <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                      {inv.date}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 font-semibold text-foreground">
                    <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>{inv.type}</span>
                  </div>
                  {inv.note && <p className="text-muted-foreground leading-relaxed">{inv.note}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
