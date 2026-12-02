import { useEffect, useState, useCallback } from "react";
import {
  Users,
  UsersRound,
  CalendarCheck,
  TrendingUp,
  ArrowRight,
  BarChart3,
  AlertTriangle,
  Trophy,
  Megaphone,
  Send,
  PenSquare,
  MessageSquare,
  CheckCircle2,
  RefreshCw,
  Wifi,
  WifiOff,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { useAuthStore } from "@/stores/authStore";
import { useStudentStore } from "@/stores/studentStore";
import { useModuleStore } from "@/stores/moduleStore";
import { analyticsAPI, studentAPI } from "@/lib/api";
import { socket } from "@/lib/socket";

const LINE_COLORS = ["#0B5AD6", "#059669", "#F59E0B"];
const CLIENT_CACHE_TTL_MS = 60 * 1000;

function readCachedDashboard(cacheKey) {
  try {
    const raw = sessionStorage.getItem(cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.ts && Date.now() - parsed.ts < CLIENT_CACHE_TTL_MS && parsed.data) {
      return parsed.data;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCachedDashboard(cacheKey, data) {
  try {
    sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // ignore storage quota errors
  }
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5 animate-pulse" aria-label="Loading dashboard">
      <div className="h-32 rounded-2xl bg-primary/20" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-32 rounded-xl border border-border bg-card p-5 space-y-4">
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-full bg-muted" />
              <div className="space-y-2 flex-1">
                <div className="h-3 w-24 rounded bg-muted" />
                <div className="h-6 w-16 rounded bg-muted" />
              </div>
            </div>
            <div className="h-3 w-20 ml-auto rounded bg-muted" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5 h-72 rounded-xl border border-border bg-card overflow-hidden">
          <div className="h-11 bg-muted/60" />
          <div className="p-5 space-y-3">
            <div className="h-44 rounded-lg bg-muted/50" />
          </div>
        </div>
        <div className="lg:col-span-7 h-72 rounded-xl border border-border bg-card overflow-hidden">
          <div className="h-11 bg-muted/60" />
          <div className="p-5 space-y-3">
            {[1, 2, 3, 4].map((r) => (
              <div key={r} className="h-9 rounded bg-muted/40" />
            ))}
          </div>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5 h-64 rounded-xl border border-border bg-card" />
        <div className="lg:col-span-4 h-64 rounded-xl border border-border bg-card" />
        <div className="lg:col-span-3 h-64 rounded-xl border border-border bg-card" />
      </div>
    </div>
  );
}

export default function Dashboard() {
  const user = useAuthStore((s) => s.user);
  const fetchStudents = useStudentStore((s) => s.fetchStudents);
  const fetchModules = useModuleStore((s) => s.fetchModules);

  const [period, setPeriod] = useState("month");
  const cacheKey = `GSN_teacher_dash_${user?.id || "teacher"}_${period}`;

  const [dashboard, setDashboard] = useState(() => readCachedDashboard(cacheKey));
  const [loading, setLoading] = useState(() => !readCachedDashboard(cacheKey));
  const [refreshing, setRefreshing] = useState(false);
  const [reviewingId, setReviewingId] = useState(null);
  const [socketConnected, setSocketConnected] = useState(() => Boolean(socket.connected));

  const fetchDashboardData = useCallback(
    async ({ silent = false, bustCache = false } = {}) => {
      if (bustCache) {
        try {
          sessionStorage.removeItem(cacheKey);
        } catch {
          // ignore
        }
      }
      if (!silent) {
        const cached = bustCache ? null : readCachedDashboard(cacheKey);
        if (cached) {
          setDashboard(cached);
          setLoading(false);
        } else {
          setLoading(true);
        }
      } else {
        setRefreshing(true);
      }

      try {
        const res = await analyticsAPI.getTeacherDashboard(period);
        if (res?.success) {
          setDashboard(res);
          writeCachedDashboard(cacheKey, res);
        }
      } catch (err) {
        toast.error("Failed to load dashboard data: " + err.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [cacheKey, period]
  );

  useEffect(() => {
    fetchDashboardData();
    fetchStudents();
    fetchModules();
  }, [fetchDashboardData, fetchStudents, fetchModules]);

  useEffect(() => {
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    const onDbChange = () => {
      fetchDashboardData({ silent: true, bustCache: true });
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    window.addEventListener("GSN_db_change", onDbChange);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      window.removeEventListener("GSN_db_change", onDbChange);
    };
  }, [fetchDashboardData]);

  const handleReviewAndNotify = async (st) => {
    setReviewingId(st.id);
    try {
      const res = await studentAPI.reviewWarning(st.id, { notifyParent: true });
      if (res?.success) {
        toast.success(res.message);
        await fetchDashboardData({ silent: true, bustCache: true });
        fetchStudents();
      }
    } catch (err) {
      toast.error("Warning action failed: " + err.message);
    } finally {
      setReviewingId(null);
    }
  };

  const formatShortClass = (lvl = "") => {
    const m = String(lvl).match(/^(Senior|Primary)\s+(\d+)/i);
    if (m) return `${m[1][0].toUpperCase()}${m[2]}`;
    return lvl || "—";
  };

  if (loading && !dashboard) {
    return <DashboardSkeleton />;
  }

  const summary = dashboard?.summary || {
    myClassesCount: 0,
    totalStudentsCount: 0,
    todayAttendance: 0,
    avgAttendance: 0,
    recordedTodaySessions: 0,
    totalRecordedSessions: 0,
    atRiskCount: 0,
  };
  const chartClasses = dashboard?.chartClasses || [];
  const attendanceSeries = dashboard?.attendanceSeries || [];
  const earlyWarnings = dashboard?.earlyWarnings || [];
  const studentPerformance = dashboard?.studentPerformance || [];
  const recentAnnouncements = dashboard?.recentAnnouncements || [];

  return (
    <div className="space-y-5">
      {/* Row 1: Hero Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#08439E] via-[#0B5AD6] to-[#1D74F5] text-white shadow-md">
        <div
          className="hidden md:block absolute right-[24%] -top-10 bottom-[-40px] w-24 bg-[#059669] opacity-90 -skew-x-12 pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="hidden md:block absolute right-[27%] -top-10 bottom-[-40px] w-4 bg-sky-200/35 -skew-x-12 pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6 px-6 py-6 sm:px-8 sm:py-7">
          <div className="max-w-xl space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  socketConnected
                    ? "bg-emerald-500/25 text-emerald-100 border border-emerald-300/30"
                    : "bg-white/15 text-blue-100"
                }`}
              >
                {socketConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                {socketConnected ? "Real-Time Sync Connected" : "Reconnecting..."}
              </span>
              <button
                type="button"
                onClick={() => fetchDashboardData({ silent: true, bustCache: true })}
                disabled={refreshing}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 hover:bg-white/25 px-2.5 py-0.5 text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} />
                {refreshing ? "Syncing..." : "Refresh"}
              </button>
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Welcome, {user?.name || "Teacher"}!
            </h2>
            <p className="text-xs sm:text-sm text-blue-100/95">
              Monitor your classes, record attendance and support your students at G.S. Nyagatare.
            </p>
          </div>

          <div className="hidden md:flex items-center justify-end shrink-0 pr-2">
            <svg viewBox="0 0 220 96" className="h-20 w-48 drop-shadow-md" aria-hidden="true">
              <rect x="12" y="34" width="196" height="54" rx="6" fill="#F8FAFC" />
              <polygon points="6,36 110,8 214,36" fill="#0F4C81" />
              <rect x="90" y="20" width="40" height="68" rx="3" fill="#E2E8F0" />
              <rect x="101" y="54" width="18" height="34" rx="2" fill="#08439E" />
              {[24, 46, 68, 138, 160, 182].map((x) => (
                <g key={x}>
                  <rect x={x} y="42" width="12" height="14" rx="1.5" fill="#38BDF8" />
                  <rect x={x} y="62" width="12" height="14" rx="1.5" fill="#0EA5E9" />
                </g>
              ))}
              <rect x="98" y="30" width="24" height="14" rx="2" fill="#059669" />
              <rect x="0" y="86" width="220" height="10" rx="5" fill="#059669" />
            </svg>
          </div>
        </div>
      </div>

      {/* Row 2: 4 Real-Data KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#08439E] text-white shadow-sm">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-semibold text-muted-foreground">My Classes</div>
              <div className="text-3xl font-extrabold text-foreground leading-tight">
                {summary.myClassesCount}
              </div>
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <Link
              to="/teacher/my-classes"
              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
            >
              View Classes <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#059669] text-white shadow-sm">
              <UsersRound className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-semibold text-muted-foreground">Total Students</div>
              <div className="text-3xl font-extrabold text-foreground leading-tight">
                {summary.totalStudentsCount}
              </div>
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <Link
              to="/teacher/student-performance"
              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
            >
              View Students <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#08439E] text-white shadow-sm">
              <CalendarCheck className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-semibold text-muted-foreground">
                {summary.recordedTodaySessions > 0 ? "Today's Attendance" : "Class Attendance Avg"}
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-foreground leading-tight">
                  {summary.todayAttendance}%
                </span>
                <span className="text-[11px] font-semibold text-muted-foreground">
                  ({summary.totalRecordedSessions} {summary.totalRecordedSessions === 1 ? "session" : "sessions"})
                </span>
              </div>
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <Link
              to="/teacher/attendance"
              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
            >
              Mark Roll Call <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#059669] text-white shadow-sm">
              <TrendingUp className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-semibold text-muted-foreground">At Risk Students</div>
              <div className="text-3xl font-extrabold text-foreground leading-tight">
                {summary.atRiskCount}
              </div>
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <Link
              to="/teacher/early-warnings"
              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
            >
              View Alerts <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Row 3: Real Attendance Overview Chart + Real Early-Warning Alerts Table */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-xl border border-border bg-card shadow-xs overflow-hidden flex flex-col">
          <div className="bg-[#08439E] text-white px-5 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sm">
              <BarChart3 className="h-4.5 w-4.5" /> Attendance Overview
            </div>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="rounded-md bg-white/15 border border-white/20 px-2.5 py-1 text-xs font-semibold text-white outline-none cursor-pointer"
            >
              <option value="month" className="text-slate-900">Last 30 Days</option>
              <option value="term" className="text-slate-900">Full Term</option>
            </select>
          </div>

          <div className="p-4 flex-1 flex flex-col justify-center">
            {attendanceSeries.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <CalendarCheck className="h-8 w-8 mx-auto text-primary/60" />
                <div className="text-xs font-bold text-foreground">
                  No roll-call attendance registers recorded in this period
                </div>
                <p className="text-[11px] text-muted-foreground max-w-xs mx-auto">
                  Record daily attendance in your classes to see live class-by-class trends here.
                </p>
                <Link
                  to="/teacher/attendance"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-bold text-primary-foreground hover:bg-primary/90"
                >
                  Record Attendance Now <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-semibold text-muted-foreground mb-3">
                  {chartClasses.map((cls, idx) => (
                    <span key={cls.id} className="inline-flex items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: LINE_COLORS[idx % LINE_COLORS.length] }}
                      />
                      {cls.code} ({cls.level})
                    </span>
                  ))}
                </div>

                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={attendanceSeries} margin={{ top: 5, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="opacity-15" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(val) => `${val}%`} />
                      {chartClasses.map((cls, idx) => (
                        <Line
                          key={cls.id}
                          type="monotone"
                          dataKey={cls.id}
                          name={`${cls.code} — ${cls.name}`}
                          stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                          strokeWidth={2.5}
                          connectNulls
                          dot={{ r: 4, fill: LINE_COLORS[idx % LINE_COLORS.length] }}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-border bg-card shadow-xs overflow-hidden flex flex-col">
          <div className="bg-[#059669] text-white px-5 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sm">
              <AlertTriangle className="h-4.5 w-4.5" /> Early-Warning Alerts
            </div>
            <Link
              to="/teacher/early-warnings"
              className="inline-flex items-center gap-1 rounded-md bg-white/15 hover:bg-white/25 px-2.5 py-1 text-xs font-semibold transition-colors"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="min-w-full divide-y divide-border text-xs">
              <thead className="bg-muted/30">
                <tr className="text-left text-[11px] font-bold text-muted-foreground">
                  <th className="px-4 py-2.5 w-10">#</th>
                  <th className="px-4 py-2.5">Student Name</th>
                  <th className="px-4 py-2.5">Risk Level</th>
                  <th className="px-4 py-2.5">Reason</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {earlyWarnings.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                      No early-warning flags in your assigned classes right now.
                    </td>
                  </tr>
                ) : (
                  earlyWarnings.slice(0, 5).map((st, idx) => (
                    <tr key={st.id} className="hover:bg-accent/20 transition-colors">
                      <td className="px-4 py-3 font-semibold text-muted-foreground">{idx + 1}</td>
                      <td className="px-4 py-3 font-bold">
                        <Link to={`/teacher/student-performance/${st.id}`} className="text-foreground hover:text-primary hover:underline">
                          {st.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            st.riskLevel === "High"
                              ? "bg-red-500/15 text-red-600 dark:text-red-400"
                              : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          }`}
                        >
                          {st.riskLevel}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{st.reason}</td>
                      <td className="px-4 py-3 text-right">
                        {st.warningReviewed ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" /> Reviewed
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={reviewingId === st.id}
                            onClick={() => handleReviewAndNotify(st)}
                            className="inline-flex h-7 items-center justify-center rounded-md bg-[#08439E] px-3.5 text-[11px] font-bold text-white hover:bg-[#08439E]/90 cursor-pointer disabled:opacity-60"
                          >
                            {reviewingId === st.id ? "Sending..." : "Review"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Row 4: Performance Table + Recent Announcements + Quick Actions */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-xl border border-border bg-card shadow-xs overflow-hidden flex flex-col">
          <div className="bg-[#08439E] text-white px-5 py-3 flex items-center gap-2 font-bold text-sm">
            <Trophy className="h-4.5 w-4.5 text-amber-300" /> My Students Performance
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="min-w-full divide-y divide-border text-xs">
              <thead className="bg-muted/30">
                <tr className="text-left text-[11px] font-bold text-muted-foreground">
                  <th className="px-3.5 py-2.5">#</th>
                  <th className="px-3.5 py-2.5">Student Name</th>
                  <th className="px-3.5 py-2.5">Class</th>
                  <th className="px-3.5 py-2.5">Average</th>
                  <th className="px-3.5 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {studentPerformance.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                      No students assigned yet. Register students under Student Register.
                    </td>
                  </tr>
                ) : (
                  studentPerformance.slice(0, 5).map((s, idx) => (
                    <tr key={s.id} className="hover:bg-accent/20">
                      <td className="px-3.5 py-2.5 text-muted-foreground font-semibold">{idx + 1}</td>
                      <td className="px-3.5 py-2.5 font-bold">
                        <Link to={`/teacher/student-performance/${s.id}`} className="text-foreground hover:text-primary hover:underline">
                          {s.name}
                        </Link>
                      </td>
                      <td className="px-3.5 py-2.5 text-muted-foreground">{formatShortClass(s.level)}</td>
                      <td className="px-3.5 py-2.5 font-bold text-foreground">{s.avgGrade}%</td>
                      <td className="px-3.5 py-2.5 text-right">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            s.status === "Needs Support"
                              ? "bg-red-500/15 text-red-700 dark:text-red-400"
                              : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="border-t border-border px-4 py-2.5 flex justify-end">
            <Link
              to="/teacher/student-performance"
              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
            >
              View Details <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl border border-border bg-card shadow-xs overflow-hidden flex flex-col">
          <div className="bg-[#059669] text-white px-5 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sm">
              <Megaphone className="h-4.5 w-4.5" /> Recent Announcements
            </div>
            <Link
              to="/teacher/announcements"
              className="inline-flex items-center gap-1 rounded-md bg-white/15 hover:bg-white/25 px-2.5 py-1 text-xs font-semibold transition-colors"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-border p-4 flex-1">
            {recentAnnouncements.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                No school announcements published yet.
              </div>
            ) : (
              recentAnnouncements.slice(0, 4).map((a) => (
                <div key={a.id} className="py-3 first:pt-1 last:pb-1 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Megaphone className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">{a.title}</p>
                      <p className="text-[11px] text-muted-foreground line-clamp-1">{a.message}</p>
                    </div>
                  </div>
                  <span className="text-[11px] text-muted-foreground shrink-0">
                    {a.date || (a.createdAt ? new Date(a.createdAt).toLocaleDateString() : "")}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-3 rounded-xl border border-border bg-card shadow-xs overflow-hidden flex flex-col">
          <div className="bg-[#08439E] text-white px-5 py-3 flex items-center gap-2 font-bold text-sm">
            <Send className="h-4.5 w-4.5" /> Quick Actions
          </div>

          <div className="p-4 grid grid-cols-2 gap-3 flex-1 items-center">
            {[
              { label: "Record Attendance", to: "/teacher/attendance", icon: CalendarCheck },
              { label: "Enter Marks", to: "/teacher/enter-marks", icon: PenSquare },
              { label: "View Reports", to: "/teacher/reports", icon: BarChart3 },
              { label: "Contact Parents", to: "/teacher/parent-communication", icon: MessageSquare },
            ].map((act) => {
              const Icon = act.icon;
              return (
                <Link
                  key={act.to}
                  to={act.to}
                  className="rounded-xl border border-border bg-background/70 hover:bg-primary/5 hover:border-primary/40 p-3.5 text-center flex flex-col items-center justify-center gap-2 transition-all h-full"
                >
                  <Icon className="h-6 w-6 text-primary" />
                  <span className="text-xs font-bold text-foreground leading-tight">{act.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
