import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  GraduationCap,
  User,
  Building2,
  BarChart3,
  Clock,
  Zap,
  UserPlus,
  Settings,
  Megaphone,
  ShieldAlert,
  Calendar,
  RefreshCw,
  Wifi,
  WifiOff,
  ArrowRight,
  CheckCircle2,
  MessageSquare,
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
} from "recharts";
import { toast } from "sonner";
import { analyticsAPI } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";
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

function clearSuperCaches(uid) {
  try {
    const prefix = `GSN_super_dash_cache_${uid}_`;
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

function SystemAdminSkeleton() {
  return (
    <div className="space-y-5 animate-pulse" aria-label="Loading System Administrator Dashboard">
      <div className="h-36 rounded-2xl bg-muted" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-xl border border-border bg-card p-4 space-y-2">
            <div className="h-3 w-24 rounded bg-muted" />
            <div className="h-7 w-16 rounded bg-muted" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5 h-72 rounded-xl border border-border bg-card" />
        <div className="lg:col-span-4 h-72 rounded-xl border border-border bg-card" />
        <div className="lg:col-span-3 h-72 rounded-xl border border-border bg-card" />
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-3 h-64 rounded-xl border border-border bg-card" />
        <div className="lg:col-span-5 h-64 rounded-xl border border-border bg-card" />
        <div className="lg:col-span-4 h-64 rounded-xl border border-border bg-card" />
      </div>
    </div>
  );
}

const getActivityIcon = (category) => {
  const c = String(category || "").toUpperCase();
  if (c === "SECURITY") return { Icon: ShieldAlert, bg: "bg-amber-500/15 text-amber-600" };
  if (c === "NOTIFICATIONS") return { Icon: MessageSquare, bg: "bg-blue-500/15 text-[#08439E]" };
  if (c === "SYSTEM") return { Icon: CheckCircle2, bg: "bg-emerald-500/15 text-[#059669]" };
  return { Icon: UserPlus, bg: "bg-primary/15 text-primary" };
};

export default function Dashboard() {
  const user = useAuthStore((s) => s.user);
  const uid = user?.id || "anon";

  const [attPeriod, setAttPeriod] = useState("term"); // "term" | "lastTerm" | "month"
  const cacheKey = `GSN_super_dash_cache_${uid}_${attPeriod}`;

  const [dashData, setDashData] = useState(() => readDashCache(cacheKey));
  const [loading, setLoading] = useState(() => !readDashCache(cacheKey));
  const [refreshing, setRefreshing] = useState(false);
  const [socketConnected, setSocketConnected] = useState(() => Boolean(socket.connected));

  const fetchPlatformData = useCallback(
    async ({ silent = false, bustCache = false } = {}) => {
      if (bustCache) clearSuperCaches(uid);
      const cached = !bustCache ? readDashCache(cacheKey) : null;
      if (cached) {
        setDashData(cached);
        setLoading(false);
        if (!silent) return;
      }

      if (silent || cached) setRefreshing(true);
      else setLoading(true);

      try {
        const res = await analyticsAPI.getSuperAdminDashboard(attPeriod);
        if (res?.success) {
          setDashData(res);
          writeDashCache(cacheKey, res);
        }
      } catch (err) {
        if (!cached) {
          toast.error(err?.message || "Failed to load System Administrator dashboard.");
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [uid, attPeriod, cacheKey]
  );

  useEffect(() => {
    fetchPlatformData();
  }, [fetchPlatformData]);

  useEffect(() => {
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    const onDbChange = () => {
      fetchPlatformData({ silent: true, bustCache: true });
    };
    window.addEventListener("GSN_db_change", onDbChange);
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      window.removeEventListener("GSN_db_change", onDbChange);
    };
  }, [fetchPlatformData]);

  if (loading && !dashData) {
    return <SystemAdminSkeleton />;
  }

  const stats = dashData?.stats || {
    totalUsers: 0,
    activeUsers: 0,
    totalStudents: 0,
    totalTeachers: 0,
    totalClasses: 0,
    schoolAdminsCount: 0,
    atRiskStudents: 0,
    atRiskPct: 0,
    smsGatewayStatus: "Connected",
  };

  const systemOverview = dashData?.systemOverview || [];
  const recentActivity = (dashData?.recentActivity || []).slice(0, 5);
  const riskDist = dashData?.riskDistribution || [
    { name: "Low Risk", value: 0, color: "#08439E" },
    { name: "Medium Risk", value: 0, color: "#059669" },
    { name: "High Risk", value: 0, color: "#E2E8F0" },
  ];
  const totalRiskPop = Math.max(
    1,
    riskDist.reduce((acc, r) => acc + Number(r.value || 0), 0)
  );
  const attendanceBars = dashData?.attendanceBars || [];
  const recentAbsences = dashData?.recentAbsences || [];

  const kpiCards = [
    {
      label: "Total Users",
      value: stats.totalUsers,
      sub: `${stats.activeUsers} active`,
      icon: Users,
      circleBg: "bg-[#08439E]",
      to: "/superadmin/user-management",
    },
    {
      label: "Total Students",
      value: stats.totalStudents,
      sub: `${stats.atRiskStudents} at risk`,
      icon: GraduationCap,
      circleBg: "bg-[#059669]",
      to: "/superadmin/reports",
    },
    {
      label: "Total Teachers",
      value: stats.totalTeachers,
      sub: `${stats.schoolAdminsCount} admins`,
      icon: User,
      circleBg: "bg-[#08439E]",
      to: "/superadmin/user-management",
    },
    {
      label: "Total Classes",
      value: stats.totalClasses ?? stats.totalModules ?? 0,
      sub: `SMS: ${stats.smsGatewayStatus}`,
      icon: Building2,
      circleBg: "bg-[#059669]",
      to: "/superadmin/school-settings",
    },
  ];

  return (
    <div className="space-y-5 pb-8">
      {/* Row 1: Hero Welcome Banner matching System Administrator mockup */}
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
                onClick={() => fetchPlatformData({ silent: true, bustCache: true })}
                disabled={refreshing}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 hover:bg-white/25 px-2.5 py-0.5 text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} />
                {refreshing ? "Syncing..." : "Refresh"}
              </button>
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Welcome, {user?.name || "System Administrator"}!
            </h2>
            <p className="text-xs sm:text-sm text-blue-50/95">
              Manage the platform and ensure smooth operation.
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

      {/* Row 2: 4 KPI Cards matching System Administrator mockup */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              to={card.to}
              className="rounded-xl border border-border bg-card p-4 shadow-xs hover:border-primary/40 transition-all flex items-center gap-3.5"
            >
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${card.circleBg} text-white shadow-xs`}
              >
                <Icon className="h-5.5 w-5.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-muted-foreground">{card.label}</div>
                <div className="flex items-baseline justify-between gap-2 mt-0.5">
                  <span className="text-2xl font-extrabold text-foreground leading-none">
                    {card.value}
                  </span>
                  <span className="text-[11px] font-bold text-[#059669] dark:text-emerald-400">
                    {card.sub}
                  </span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Row 3: System Overview | Recent Activities | Quick Actions */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Panel 1: System Overview */}
        <div className="lg:col-span-5 rounded-xl border border-border bg-card p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
              <BarChart3 className="h-4.5 w-4.5 text-[#08439E]" /> System Overview
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#08439E]" /> Users
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#059669]" /> Students
              </span>
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={systemOverview} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="opacity-15" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="users"
                  name="Users"
                  stroke="#08439E"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: "#08439E" }}
                />
                <Line
                  type="monotone"
                  dataKey="students"
                  name="Students"
                  stroke="#059669"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: "#059669" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Panel 2: Recent Activities */}
        <div className="lg:col-span-4 rounded-xl border border-border bg-card p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <Clock className="h-4.5 w-4.5 text-[#08439E]" /> Recent Activities
              </div>
              <Link
                to="/superadmin/system-logs"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#08439E] dark:text-blue-400 hover:underline"
              >
                View All <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {recentActivity.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                No audit events recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-border/70 text-xs">
                {recentActivity.map((log) => {
                  const { Icon, bg } = getActivityIcon(log.category);
                  return (
                    <div key={log.id} className="py-2.5 first:pt-1 last:pb-1 flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${bg}`}>
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-foreground line-clamp-1">{log.action}</div>
                          <div className="text-[10px] text-muted-foreground truncate">
                            {log.user} &bull; {log.category}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] text-muted-foreground shrink-0">
                        {log.createdAt ? new Date(log.createdAt).toLocaleDateString() : log.time}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Panel 3: Quick Actions (4 full-width stacked colored buttons matching mockup) */}
        <div className="lg:col-span-3 rounded-xl border border-border bg-card p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-foreground mb-3">
            <Zap className="h-4.5 w-4.5 text-[#08439E]" /> Quick Actions
          </div>

          <div className="space-y-2.5 flex-1 flex flex-col justify-center">
            <Link
              to="/superadmin/user-management"
              className="flex h-11 items-center gap-3 rounded-lg bg-[#08439E] hover:bg-[#08439E]/90 px-4 text-xs font-bold text-white shadow-xs transition-all"
            >
              <UserPlus className="h-4 w-4 shrink-0" /> Manage Users
            </Link>
            <Link
              to="/superadmin/school-settings"
              className="flex h-11 items-center gap-3 rounded-lg bg-[#059669] hover:bg-[#059669]/90 px-4 text-xs font-bold text-white shadow-xs transition-all"
            >
              <Settings className="h-4 w-4 shrink-0" /> System Settings
            </Link>
            <Link
              to="/superadmin/reports"
              className="flex h-11 items-center gap-3 rounded-lg bg-[#08439E] hover:bg-[#08439E]/90 px-4 text-xs font-bold text-white shadow-xs transition-all"
            >
              <BarChart3 className="h-4 w-4 shrink-0" /> View Reports
            </Link>
            <Link
              to="/superadmin/announcements"
              className="flex h-11 items-center gap-3 rounded-lg bg-[#059669] hover:bg-[#059669]/90 px-4 text-xs font-bold text-white shadow-xs transition-all"
            >
              <Megaphone className="h-4 w-4 shrink-0" /> Send Announcement
            </Link>
          </div>
        </div>
      </div>

      {/* Row 4: Student Risk Distribution | Attendance Trend | Recently Recorded Absences */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Panel 1: Student Risk Distribution */}
        <div className="lg:col-span-3 rounded-xl border border-border bg-card p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-foreground mb-2">
            <ShieldAlert className="h-4.5 w-4.5 text-[#08439E]" /> Student Risk Distribution
          </div>

          <div className="flex items-center justify-between gap-2 my-auto">
            <div className="relative h-44 w-36 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={riskDist}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={42}
                    outerRadius={62}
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
                <span className="text-xl font-extrabold text-foreground leading-none">
                  {stats.atRiskPct ?? 0}%
                </span>
                <span className="text-[10px] font-semibold text-muted-foreground mt-0.5">
                  At Risk
                </span>
              </div>
            </div>

            <div className="space-y-2.5 text-xs flex-1">
              {riskDist.map((item) => {
                const pct = Math.round((Number(item.value || 0) / totalRiskPop) * 100);
                return (
                  <div key={item.name} className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground font-medium">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0 border border-border/50"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.name}
                    </span>
                    <span className="font-bold text-foreground">{pct}%</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Panel 2: Attendance Trend */}
        <div className="lg:col-span-5 rounded-xl border border-border bg-card p-5 shadow-xs flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
              <Calendar className="h-4.5 w-4.5 text-[#08439E]" /> Attendance Trend
            </div>

            <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5 text-[11px] font-semibold">
              {[
                { key: "term", label: "This Term" },
                { key: "lastTerm", label: "Last Term" },
                { key: "month", label: "This Month" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setAttPeriod(tab.key)}
                  className={`rounded px-2.5 py-1 transition-colors cursor-pointer ${
                    attPeriod === tab.key
                      ? "bg-[#08439E] text-white"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-center gap-4 text-[11px] font-semibold text-muted-foreground mb-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#08439E]" /> Present %
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#059669]" /> Absent %
            </span>
          </div>

          <div className="h-44 w-full">
            {attendanceBars.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-muted-foreground text-center">
                No attendance sessions recorded in this period yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={attendanceBars} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="opacity-15" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(v) => `${v}%`} />
                  <Bar dataKey="present" name="Present" fill="#08439E" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="absent" name="Absent" fill="#059669" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Panel 3: Recently Recorded Absences */}
        <div className="lg:col-span-4 rounded-xl border border-border bg-card p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <Users className="h-4.5 w-4.5 text-[#08439E]" /> Recently Recorded Absences
              </div>
              <Link
                to="/superadmin/reports"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#08439E] dark:text-blue-400 hover:underline"
              >
                View All <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-border text-xs">
                <thead>
                  <tr className="text-left text-[10px] uppercase text-muted-foreground">
                    <th className="py-2 pr-2 font-semibold">Student Name</th>
                    <th className="py-2 px-2 font-semibold">Class</th>
                    <th className="py-2 px-2 font-semibold">Date</th>
                    <th className="py-2 pl-2 text-right font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {recentAbsences.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-muted-foreground">
                        No absences or low-attendance flags recorded.
                      </td>
                    </tr>
                  ) : (
                    recentAbsences.slice(0, 4).map((row) => (
                      <tr key={row.id}>
                        <td className="py-2.5 pr-2 font-semibold text-foreground">
                          {row.studentName}
                        </td>
                        <td className="py-2.5 px-2 text-muted-foreground">{row.className}</td>
                        <td className="py-2.5 px-2 text-muted-foreground">{row.date || "—"}</td>
                        <td className="py-2.5 pl-2 text-right">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              row.status === "Late"
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                                : "bg-red-500/15 text-red-600 dark:text-red-400"
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
