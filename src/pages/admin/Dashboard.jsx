import { useState, useEffect, useCallback } from "react";
import {
  Users,
  UserPlus,
  UsersRound,
  CalendarCheck,
  AlertTriangle,
  Mail,
  TrendingUp,
  Trophy,
  ShieldAlert,
  Clock,
  Zap,
  ArrowRight,
  RefreshCw,
  Wifi,
  WifiOff,
  CheckCircle2,
  BarChart3,
  Loader2,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LabelList,
} from "recharts";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { useAuthStore } from "@/stores/authStore";
import { analyticsAPI, studentAPI } from "@/lib/api";
import { socket } from "@/lib/socket";

const CACHE_TTL_MS = 60 * 1000;

function readDashCache(key) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.ts && Date.now() - parsed.ts < CACHE_TTL_MS && parsed.data) {
      return parsed.data;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeDashCache(key, data) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // ignore storage errors
  }
}

function clearAdminDashCaches(uid) {
  try {
    const prefix = `GSN_admin_dash_cache_${uid}_`;
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(prefix)) {
        sessionStorage.removeItem(k);
      }
    }
  } catch {
    // ignore storage errors
  }
}

function HeadTeacherDashboardSkeleton() {
  return (
    <div className="space-y-5 animate-pulse" aria-label="Loading Head Teacher Dashboard">
      <div className="h-36 rounded-2xl bg-muted" />
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-24 rounded-xl border border-border bg-card p-4 space-y-2">
            <div className="h-3 w-20 rounded bg-muted" />
            <div className="h-7 w-14 rounded bg-muted" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-4 h-72 rounded-xl border border-border bg-card" />
        <div className="lg:col-span-4 h-72 rounded-xl border border-border bg-card" />
        <div className="lg:col-span-4 h-72 rounded-xl border border-border bg-card" />
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5 h-64 rounded-xl border border-border bg-card" />
        <div className="lg:col-span-4 h-64 rounded-xl border border-border bg-card" />
        <div className="lg:col-span-3 h-64 rounded-xl border border-border bg-card" />
      </div>
    </div>
  );
}

export default function Dashboard() {
  const user = useAuthStore((s) => s.user);
  const uid = user?.id || "anon";

  const [period, setPeriod] = useState("term"); // "term" | "month"
  const [perfGroup, setPerfGroup] = useState("level"); // "level" | "module"
  const cacheKey = `GSN_admin_dash_cache_${uid}_${period}`;

  const [dashData, setDashData] = useState(() => readDashCache(cacheKey));
  const [loading, setLoading] = useState(() => !readDashCache(cacheKey));
  const [refreshing, setRefreshing] = useState(false);
  const [socketConnected, setSocketConnected] = useState(() => Boolean(socket.connected));
  const [reviewingId, setReviewingId] = useState(null);

  const fetchDashboard = useCallback(
    async ({ silent = false, bustCache = false } = {}) => {
      if (bustCache) clearAdminDashCaches(uid);
      const cached = !bustCache ? readDashCache(cacheKey) : null;
      if (cached) {
        setDashData(cached);
        setLoading(false);
        if (!silent) return;
      }

      if (silent || cached) setRefreshing(true);
      else setLoading(true);

      try {
        const res = await analyticsAPI.getDashboard(period);
        if (res?.success && res.data) {
          setDashData(res.data);
          writeDashCache(cacheKey, res.data);
        }
      } catch (err) {
        if (!cached) {
          toast.error(err?.message || "Failed to load Head Teacher dashboard data.");
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [uid, period, cacheKey]
  );

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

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
        type === "user_change" ||
        type === "settings_change" ||
        type === "announcement_change"
      ) {
        fetchDashboard({ silent: true, bustCache: true });
      }
    };
    window.addEventListener("GSN_db_change", onDbChange);
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      window.removeEventListener("GSN_db_change", onDbChange);
    };
  }, [fetchDashboard]);

  const handleReviewStudent = async (st) => {
    setReviewingId(st.id);
    try {
      const res = await studentAPI.reviewWarning(st.id, { notifyParent: true });
      if (res?.success) {
        toast.success(res.message);
        fetchDashboard({ silent: true, bustCache: true });
      } else {
        toast.error(res?.message || "Failed to review warning.");
      }
    } catch (err) {
      toast.error(err?.message || "Review dispatch failed.");
    } finally {
      setReviewingId(null);
    }
  };

  if (loading && !dashData) {
    return <HeadTeacherDashboardSkeleton />;
  }

  const summary = dashData?.summary || {
    totalStudents: 0,
    totalTeachers: 0,
    totalParents: 0,
    classesCount: 0,
    averageAttendance: 0,
    averageGrade: 0,
    atRiskCount: 0,
    highRiskCount: 0,
    mediumRiskCount: 0,
    lowRiskCount: 0,
    thresholds: { attendanceLimit: 80, gpaWarningLimit: 60 },
    parentEngagement: { smsSentTotal: 0, engagementRate: 0 },
  };

  const attendanceTrend = dashData?.attendanceTrend || [];
  const barSeries =
    perfGroup === "module"
      ? dashData?.performanceByModule || []
      : dashData?.performanceByLevel || [];
  const riskDist = dashData?.riskDistribution || [
    { name: "High Risk", value: 0, color: "#08439E" },
    { name: "Medium Risk", value: 0, color: "#059669" },
    { name: "Low Risk", value: 0, color: "#CBD5E1" },
  ];
  const totalStudentsForPie = Math.max(
    1,
    riskDist.reduce((acc, r) => acc + Number(r.value || 0), 0)
  );
  const recentAttentionStudents = dashData?.recentAttentionStudents || [];
  const recentActivities = dashData?.recentActivities || [];

  const kpiCards = [
    {
      label: "Total Students",
      value: summary.totalStudents,
      sub: `${summary.classesCount} classes`,
      icon: Users,
      circleBg: "bg-[#08439E]",
      to: "/admin/students",
    },
    {
      label: "Total Teachers",
      value: summary.totalTeachers,
      sub: "Active staff",
      icon: UserPlus,
      circleBg: "bg-[#059669]",
      to: "/admin/teachers",
    },
    {
      label: "Total Parents",
      value: summary.totalParents,
      sub: `${summary.parentEngagement?.engagementRate ?? 0}% engaged`,
      icon: UsersRound,
      circleBg: "bg-[#08439E]",
      to: "/admin/parents",
    },
    {
      label: "Attendance Rate",
      value: `${summary.averageAttendance}%`,
      sub: `Min ${summary.thresholds?.attendanceLimit ?? 80}%`,
      icon: CalendarCheck,
      circleBg: "bg-[#059669]",
      to: "/admin/attendance",
    },
    {
      label: "Students at Risk",
      value: summary.atRiskCount,
      sub: `${summary.highRiskCount} High`,
      icon: AlertTriangle,
      circleBg: "bg-[#08439E]",
      to: "/admin/early-warnings",
    },
    {
      label: "SMS Sent",
      value: summary.parentEngagement?.smsSentTotal ?? 0,
      sub: "Parent alerts",
      icon: Mail,
      circleBg: "bg-[#059669]",
      to: "/admin/sms-notifications",
    },
  ];

  return (
    <div className="space-y-5 pb-8">
      {/* Row 1: Hero Welcome Banner matching Head Teacher mockup */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#08439E] via-[#0B5AD6] to-[#059669] text-white shadow-md">
        <div
          className="hidden md:block absolute right-[28%] -top-10 bottom-[-40px] w-16 bg-emerald-400/25 -skew-x-12 pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="hidden md:block absolute right-[26.5%] -top-10 bottom-[-40px] w-3 bg-sky-200/35 -skew-x-12 pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 px-6 py-5 sm:px-8 sm:py-6">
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
                {socketConnected ? "Live Sync Connected" : "Offline"}
              </span>
              <button
                type="button"
                onClick={() => fetchDashboard({ silent: true, bustCache: true })}
                disabled={refreshing}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 hover:bg-white/25 px-2.5 py-0.5 text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} />
                {refreshing ? "Syncing..." : "Refresh"}
              </button>
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Welcome, {user?.name || "Head Teacher"}!
            </h2>
            <p className="text-xs sm:text-sm text-blue-50/95">
              Monitor school progress and ensure every student succeeds.
            </p>
          </div>

          {/* Architectural Campus Building Illustration */}
          <div className="hidden md:flex items-center justify-end shrink-0 pr-2">
            <svg viewBox="0 0 260 112" className="h-24 w-56 drop-shadow-md" aria-hidden="true">
              <rect x="6" y="96" width="248" height="12" rx="6" fill="#047857" />
              <rect x="24" y="42" width="212" height="56" rx="4" fill="#F8FAFC" />
              <polygon points="16,44 130,14 244,44" fill="#0F4C81" />
              <rect x="108" y="26" width="44" height="72" rx="2" fill="#E2E8F0" />
              <rect x="120" y="64" width="20" height="34" rx="2" fill="#08439E" />
              <rect x="116" y="34" width="28" height="16" rx="2" fill="#059669" />
              {[34, 54, 74, 88, 162, 182, 202, 218].map((x) => (
                <g key={x}>
                  <rect x={x} y="50" width="11" height="13" rx="1.5" fill="#0284C7" />
                  <rect x={x} y="70" width="11" height="14" rx="1.5" fill="#38BDF8" />
                </g>
              ))}
              <circle cx="18" cy="76" r="12" fill="#10B981" />
              <circle cx="242" cy="74" r="13" fill="#10B981" />
            </svg>
          </div>
        </div>
      </div>

      {/* Row 2: 6 Compact KPI Cards matching mockup */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              to={card.to}
              className="rounded-xl border border-border bg-card p-3.5 shadow-xs hover:border-primary/40 transition-all flex items-center gap-3"
            >
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${card.circleBg} text-white shadow-xs`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-muted-foreground truncate">
                  {card.label}
                </div>
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <span className="text-xl font-extrabold text-foreground leading-tight">
                    {card.value}
                  </span>
                  <span className="text-[10px] font-bold text-[#059669] dark:text-emerald-400">
                    {card.sub}
                  </span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Row 3: 3 Analytics Panels (Attendance Trend | Academic Performance | Student Risk Overview) */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Panel 1: Attendance Trend */}
        <div className="lg:col-span-4 rounded-xl border border-border bg-card shadow-xs overflow-hidden flex flex-col">
          <div className="bg-[#08439E] text-white px-4 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold">
              <TrendingUp className="h-4 w-4" /> Attendance Trend
            </div>
            <select
              aria-label="Attendance trend timeframe"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="rounded-md bg-white/15 border border-white/25 px-2 py-0.5 text-[11px] font-semibold text-white outline-none cursor-pointer"
            >
              <option value="term" className="text-slate-900">
                This Term
              </option>
              <option value="month" className="text-slate-900">
                This Month
              </option>
            </select>
          </div>

          <div className="p-4 flex-1 flex flex-col justify-between">
            <div className="flex items-center justify-center gap-4 text-[11px] font-semibold text-muted-foreground mb-2">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#08439E]" /> Attendance %
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#059669]" /> Policy Target ({summary.thresholds?.attendanceLimit ?? 80}%)
              </span>
            </div>

            {attendanceTrend.length === 0 ? (
              <div className="h-48 flex items-center justify-center text-xs text-muted-foreground text-center">
                No attendance sessions recorded in this period yet.
              </div>
            ) : (
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={attendanceTrend} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="opacity-15" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(v) => `${v}%`} />
                    <Line
                      type="monotone"
                      dataKey="attendanceRate"
                      name="Attendance Rate"
                      stroke="#08439E"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: "#08439E" }}
                    />
                    <Line
                      type="monotone"
                      dataKey="targetRate"
                      name="Policy Target"
                      stroke="#059669"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Panel 2: Academic Performance */}
        <div className="lg:col-span-4 rounded-xl border border-border bg-card shadow-xs overflow-hidden flex flex-col">
          <div className="bg-[#059669] text-white px-4 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Trophy className="h-4 w-4" /> Academic Performance
            </div>
            <select
              aria-label="Academic performance grouping"
              value={perfGroup}
              onChange={(e) => setPerfGroup(e.target.value)}
              className="rounded-md bg-white/15 border border-white/25 px-2 py-0.5 text-[11px] font-semibold text-white outline-none cursor-pointer"
            >
              <option value="level" className="text-slate-900">
                By Class Level
              </option>
              <option value="module" className="text-slate-900">
                By Subject
              </option>
            </select>
          </div>

          <div className="p-4 flex-1 flex flex-col justify-between">
            <div className="flex items-center justify-center gap-4 text-[11px] font-semibold text-muted-foreground mb-2">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#08439E]" /> Avg Marks %
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#059669]" /> Avg Attendance %
              </span>
            </div>

            {barSeries.length === 0 ? (
              <div className="h-48 flex items-center justify-center text-xs text-muted-foreground text-center">
                No class performance data recorded yet.
              </div>
            ) : (
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barSeries} margin={{ top: 16, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="opacity-15" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(v) => `${v}%`} />
                    <Bar dataKey="avgGrade" name="Avg Marks" fill="#08439E" radius={[4, 4, 0, 0]}>
                      <LabelList dataKey="avgGrade" position="top" formatter={(v) => `${v}%`} style={{ fontSize: 10, fill: "#64748b" }} />
                    </Bar>
                    <Bar dataKey="avgAttendance" name="Avg Attendance" fill="#059669" radius={[4, 4, 0, 0]}>
                      <LabelList dataKey="avgAttendance" position="top" formatter={(v) => `${v}%`} style={{ fontSize: 10, fill: "#64748b" }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Panel 3: Student Risk Overview */}
        <div className="lg:col-span-4 rounded-xl border border-border bg-card shadow-xs overflow-hidden flex flex-col">
          <div className="bg-[#08439E] text-white px-4 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold">
              <ShieldAlert className="h-4 w-4" /> Student Risk Overview
            </div>
            <Link
              to="/admin/early-warnings"
              className="text-[11px] font-semibold text-blue-100 hover:underline"
            >
              Details &rarr;
            </Link>
          </div>

          <div className="p-4 flex-1 flex items-center justify-between gap-2">
            <div className="relative h-48 w-44 shrink-0 mx-auto sm:mx-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={riskDist}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={72}
                    paddingAngle={3}
                  >
                    {riskDist.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-2xl font-extrabold text-foreground leading-none">
                  {summary.atRiskCount}
                </span>
                <span className="text-[11px] font-semibold text-muted-foreground mt-0.5">
                  At Risk
                </span>
              </div>
            </div>

            <div className="flex-1 space-y-2.5 text-xs">
              {riskDist.map((r) => {
                const pct = Math.round((Number(r.value || 0) / totalStudentsForPie) * 100);
                return (
                  <div key={r.name} className="flex items-start gap-2">
                    <span
                      className="mt-1 h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: r.color }}
                    />
                    <div>
                      <div className="font-bold text-foreground">{r.name}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {r.value} ({pct}%)
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Row 4: Recent Students Requiring Attention | Recent Activities | Quick Actions */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Table: Recent Students Requiring Attention */}
        <div className="lg:col-span-5 rounded-xl border border-border bg-card shadow-xs overflow-hidden flex flex-col">
          <div className="bg-[#08439E] text-white px-4 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Users className="h-4 w-4" /> Recent Students Requiring Attention
            </div>
            <Link
              to="/admin/early-warnings"
              className="inline-flex items-center gap-1 rounded bg-white/15 hover:bg-white/25 px-2 py-0.5 text-[11px] font-semibold"
            >
              View All <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="min-w-full divide-y divide-border text-xs">
              <thead className="bg-muted/30">
                <tr className="text-left text-[10px] uppercase text-muted-foreground">
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Student Name</th>
                  <th className="px-3 py-2">Class</th>
                  <th className="px-3 py-2 text-center">Att.</th>
                  <th className="px-3 py-2 text-center">Avg</th>
                  <th className="px-3 py-2 text-center">Risk Level</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recentAttentionStudents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-muted-foreground">
                      No students enrolled in database yet.
                    </td>
                  </tr>
                ) : (
                  recentAttentionStudents.map((st, idx) => (
                    <tr key={st.id} className="hover:bg-accent/20">
                      <td className="px-3 py-2.5 text-muted-foreground font-semibold">{idx + 1}</td>
                      <td className="px-3 py-2.5 font-bold">
                        <Link
                          to={`/admin/students/${st.id}`}
                          className="text-foreground hover:text-primary hover:underline"
                        >
                          {st.name}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground">{st.classLabel}</td>
                      <td className="px-3 py-2.5 text-center font-semibold">{st.attendance}%</td>
                      <td className="px-3 py-2.5 text-center font-semibold">{st.avgGrade}%</td>
                      <td className="px-3 py-2.5 text-center">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            st.riskLevel === "High"
                              ? "bg-red-500/15 text-red-600 dark:text-red-400"
                              : st.riskLevel === "Medium"
                                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                                : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          }`}
                        >
                          {st.riskLevel}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {st.warningReviewed ? (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" /> Done
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={reviewingId === st.id}
                            onClick={() => handleReviewStudent(st)}
                            className="inline-flex h-6 items-center gap-1 rounded bg-[#08439E] px-2.5 text-[10px] font-bold text-white hover:bg-[#08439E]/90 cursor-pointer disabled:opacity-60"
                          >
                            {reviewingId === st.id && (
                              <Loader2 className="h-2.5 w-2.5 animate-spin" />
                            )}
                            Review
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

        {/* Feed: Recent Activities */}
        <div className="lg:col-span-4 rounded-xl border border-border bg-card shadow-xs overflow-hidden flex flex-col">
          <div className="bg-[#059669] text-white px-4 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Clock className="h-4 w-4" /> Recent Activities
            </div>
            <Link
              to="/admin/interventions"
              className="inline-flex items-center gap-1 rounded bg-white/15 hover:bg-white/25 px-2 py-0.5 text-[11px] font-semibold"
            >
              View All <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="p-4 flex-1">
            {recentActivities.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                No recent interventions or system activities logged yet.
              </div>
            ) : (
              <ul className="space-y-3 border-l-2 border-emerald-500/30 pl-3.5 text-xs">
                {recentActivities.map((act) => (
                  <li key={act.id} className="relative">
                    <span
                      className="absolute -left-[19px] top-1 h-2.5 w-2.5 rounded-full bg-[#059669] ring-2 ring-card"
                      aria-hidden="true"
                    />
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-foreground font-medium leading-snug">
                        {act.text}
                      </span>
                      <span className="text-[10px] text-muted-foreground shrink-0">
                        {act.date}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Card: Quick Actions */}
        <div className="lg:col-span-3 rounded-xl border border-border bg-card shadow-xs overflow-hidden flex flex-col">
          <div className="bg-[#08439E] text-white px-4 py-2.5 flex items-center gap-2 text-sm font-bold">
            <Zap className="h-4 w-4" /> Quick Actions
          </div>

          <div className="p-4 grid grid-cols-2 gap-3 flex-1 items-center">
            {[
              { label: "Manage Students", to: "/admin/students", icon: Users, accent: "text-[#08439E]" },
              { label: "Manage Teachers", to: "/admin/teachers", icon: UserPlus, accent: "text-[#059669]" },
              { label: "View Attendance", to: "/admin/attendance", icon: CalendarCheck, accent: "text-[#08439E]" },
              { label: "View Reports", to: "/admin/reports-analytics", icon: BarChart3, accent: "text-[#059669]" },
            ].map((act) => {
              const Icon = act.icon;
              return (
                <Link
                  key={act.to}
                  to={act.to}
                  className="rounded-xl border border-border bg-background/70 hover:bg-primary/5 hover:border-primary/40 p-3.5 text-center flex flex-col items-center justify-center gap-2 transition-all h-full"
                >
                  <Icon className={`h-6 w-6 ${act.accent}`} />
                  <span className="text-xs font-bold text-foreground leading-tight">
                    {act.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
