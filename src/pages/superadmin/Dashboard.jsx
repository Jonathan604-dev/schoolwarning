import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  Database,
  KeyRound,
  Lock,
  Mail,
  MessageSquare,
  RefreshCw,
  ScrollText,
  Server,
  Settings,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  AlertTriangle,
  Info,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { analyticsAPI, logsAPI, userAPI, settingsAPI } from "@/lib/api";

export default function Dashboard() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalUsers: 0,
    activeUsers: 0,
    deactivatedUsers: 0,
    schoolAdminsCount: 0,
    teachersCount: 0,
    sysAdminsCount: 1,
    totalAuditEvents: 0,
    securityWarnings: 0,
    systemUptimeSeconds: 0,
    databaseMode: "Active",
    smsGatewayStatus: "Connected",
    emailGatewayStatus: "Connected",
    securityStatus: "Protected",
  });
  const [recentLogs, setRecentLogs] = useState([]);
  const [roleBreakdown, setRoleBreakdown] = useState([]);
  const [auditBreakdown, setAuditBreakdown] = useState([]);

  const fetchPlatformData = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, usersRes, logsRes, cfgRes] = await Promise.all([
        analyticsAPI.getSuperAdminDashboard(),
        userAPI.getAll("ALL"),
        logsAPI.getAll({}),
        settingsAPI.get().catch(() => ({ success: false })),
      ]);

      const allUsers = usersRes?.users || [];
      const allLogs = logsRes?.logs || dashRes?.recentActivity || [];
      const s = dashRes?.stats || {};
      const cfg = cfgRes?.settings || {};

      const schoolAdmins = allUsers.filter((u) => u.role === "CAMPUS_ADMIN").length;
      const teachers = allUsers.filter((u) => u.role === "TEACHER").length;
      const sysAdmins = allUsers.filter((u) => u.role === "SUPER_ADMIN").length;
      const active = allUsers.filter((u) => (u.status || "active") === "active").length;
      const inactive = allUsers.length - active;

      setStats({
        totalUsers: allUsers.length || s.totalUsers || 0,
        activeUsers: active || s.activeUsers || 0,
        deactivatedUsers: inactive,
        schoolAdminsCount: schoolAdmins || s.schoolAdminsCount || 0,
        teachersCount: teachers || s.teachersCount || 0,
        sysAdminsCount: sysAdmins || s.sysAdminsCount || 1,
        totalAuditEvents: allLogs.length,
        securityWarnings: allLogs.filter((l) => l.severity === "warning").length,
        systemUptimeSeconds: s.systemUptimeSeconds || 0,
        databaseMode: s.databaseMode || "Operational",
        smsGatewayStatus: cfg.smsEnabled === false ? "Disabled" : (s.smsGatewayStatus || "Connected"),
        emailGatewayStatus: cfg.emailEnabled === false ? "Disabled" : (s.emailGatewayStatus || "Connected"),
        securityStatus: cfg.maintenanceMode ? "Maintenance" : (s.securityStatus || "Protected"),
      });

      setRoleBreakdown([
        { role: "School Admins", count: schoolAdmins },
        { role: "Teachers", count: teachers },
        { role: "System Admins", count: sysAdmins },
      ]);

      const categoryCounts = allLogs.reduce((acc, item) => {
        const key = item.category || "SYSTEM";
        acc[key] = (acc[key] || 0) + 1;
        return acc;
      }, {});

      const palette = ["#2563eb", "#10b981", "#f59e0b", "#8b5cf6", "#64748b"];
      const dist = Object.entries(categoryCounts).map(([name, value], idx) => ({
        name,
        value,
        color: palette[idx % palette.length],
      }));
      setAuditBreakdown(dist.length > 0 ? dist : [{ name: "SYSTEM", value: 1, color: "#2563eb" }]);
      setRecentLogs(allLogs.slice(0, 8));
    } catch (err) {
      console.error("Dashboard load error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPlatformData();
    const onChange = () => fetchPlatformData();
    window.addEventListener("GSN_db_change", onChange);
    return () => window.removeEventListener("GSN_db_change", onChange);
  }, [fetchPlatformData]);

  const formatUptime = (secs) => {
    const mins = Math.floor(secs / 60);
    const hrs = Math.floor(mins / 60);
    if (hrs > 0) return `${hrs}h ${mins % 60}m`;
    if (mins > 0) return `${mins}m ${secs % 60}s`;
    return `${secs}s`;
  };

  const kpiCards = [
    {
      label: "Active Staff Accounts",
      value: `${stats.activeUsers} / ${stats.totalUsers}`,
      sub: `${stats.deactivatedUsers} deactivated`,
      icon: UserCheck,
      tone: "text-emerald-600 bg-emerald-500/10",
    },
    {
      label: "School Admins & Teachers",
      value: `${stats.schoolAdminsCount} / ${stats.teachersCount}`,
      sub: "Registered staff directory",
      icon: Users,
      tone: "text-blue-600 bg-blue-500/10",
    },
    {
      label: "Notification Gateways",
      value: stats.smsGatewayStatus,
      sub: `Email relay: ${stats.emailGatewayStatus}`,
      icon: MessageSquare,
      tone: "text-purple-600 bg-purple-500/10",
    },
    {
      label: "Audit & Security Events",
      value: stats.totalAuditEvents,
      sub: `${stats.securityWarnings} security warnings`,
      icon: ShieldCheck,
      tone: "text-amber-600 bg-amber-500/10",
    },
  ];

  const services = [
    {
      name: "Authentication & RBAC API",
      status: stats.securityStatus,
      detail: "JWT + Account Status Enforcement",
      icon: Lock,
      ok: stats.securityStatus === "Protected",
    },
    {
      name: "Database & Storage Engine",
      status: stats.databaseMode,
      detail: `Uptime: ${formatUptime(stats.systemUptimeSeconds)}`,
      icon: Database,
      ok: true,
    },
    {
      name: "Parent SMS Alert Gateway",
      status: stats.smsGatewayStatus,
      detail: "Sender ID: GS-NYAGATARE",
      icon: MessageSquare,
      ok: stats.smsGatewayStatus === "Connected",
    },
    {
      name: "Email Notification Relay",
      status: stats.emailGatewayStatus,
      detail: "alerts@gsnyagatare.rw",
      icon: Mail,
      ok: stats.emailGatewayStatus === "Connected",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            System Administrator Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            Technical governance, account provisioning, SMS/Email gateways, security control, and system health for G.S NYAGATARE.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={fetchPlatformData}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-card px-3.5 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh Health
          </button>
          <button
            onClick={() => navigate("/superadmin/admins")}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-[color:var(--uk-blue)] px-4 text-xs font-semibold text-white hover:bg-[color:var(--uk-blue)]/90 shadow-sm cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" /> Register School Admin / Teacher
          </button>
        </div>
      </div>

      {/* Role Scope Clarification Banner */}
      <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 text-xs">
        <Info className="h-4 w-4 shrink-0 text-primary mt-0.5" />
        <p className="text-muted-foreground leading-relaxed">
          <strong className="text-foreground">Platform Management Scope:</strong> This System Administrator console manages user accounts, role permissions, security access control, SMS/Email gateways, and audit logs. Daily attendance registers and student academic marks are managed by <strong className="text-foreground">School Administrators</strong> and <strong className="text-foreground">Teachers</strong> in their respective dashboards.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-start justify-between">
              <div className="space-y-1">
                <span className="text-xs font-semibold text-muted-foreground">{card.label}</span>
                <div className="text-2xl font-bold text-foreground">{card.value}</div>
                <span className="text-[11px] text-muted-foreground block">{card.sub}</span>
              </div>
              <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${card.tone}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Administrative Actions & Service Health */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Service Health */}
        <div className="lg:col-span-2 rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-[color:var(--uk-blue)]" />
              <h2 className="text-sm font-bold text-foreground">Core Platform Service Health</h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600">
              <Activity className="h-3 w-3" /> Operational
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {services.map((svc) => {
              const Icon = svc.icon;
              return (
                <div key={svc.name} className="rounded-lg border border-border bg-background p-3.5 flex items-start gap-3">
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${svc.ok ? "bg-emerald-500/10 text-emerald-600" : "bg-amber-500/10 text-amber-600"}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-foreground truncate">{svc.name}</span>
                      <span className={`text-[10px] font-bold uppercase ${svc.ok ? "text-emerald-600" : "text-amber-600"}`}>
                        {svc.status}
                      </span>
                    </div>
                    <span className="text-[11px] text-muted-foreground block mt-0.5">{svc.detail}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Quick Governance Shortcuts */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-foreground border-b border-border pb-3">Quick Governance Controls</h2>
          <button
            onClick={() => navigate("/superadmin/admins")}
            className="w-full flex items-center gap-3 rounded-lg border border-border bg-background p-3 text-left hover:border-primary/40 transition-colors cursor-pointer"
          >
            <Users className="h-4 w-4 text-blue-600 shrink-0" />
            <div>
              <div className="text-xs font-bold text-foreground">Manage User Accounts</div>
              <div className="text-[11px] text-muted-foreground">Register staff, activate/deactivate, reset passwords</div>
            </div>
          </button>
          <button
            onClick={() => navigate("/superadmin/roles")}
            className="w-full flex items-center gap-3 rounded-lg border border-border bg-background p-3 text-left hover:border-primary/40 transition-colors cursor-pointer"
          >
            <KeyRound className="h-4 w-4 text-purple-600 shrink-0" />
            <div>
              <div className="text-xs font-bold text-foreground">Roles & Access Control</div>
              <div className="text-[11px] text-muted-foreground">Assign permissions per administrative role</div>
            </div>
          </button>
          <button
            onClick={() => navigate("/superadmin/settings")}
            className="w-full flex items-center gap-3 rounded-lg border border-border bg-background p-3 text-left hover:border-primary/40 transition-colors cursor-pointer"
          >
            <Settings className="h-4 w-4 text-emerald-600 shrink-0" />
            <div>
              <div className="text-xs font-bold text-foreground">SMS, Email & Security Config</div>
              <div className="text-[11px] text-muted-foreground">Configure notification gateways & password rules</div>
            </div>
          </button>
          <button
            onClick={() => navigate("/superadmin/logs")}
            className="w-full flex items-center gap-3 rounded-lg border border-border bg-background p-3 text-left hover:border-primary/40 transition-colors cursor-pointer"
          >
            <ScrollText className="h-4 w-4 text-amber-600 shrink-0" />
            <div>
              <div className="text-xs font-bold text-foreground">Inspect Audit Trail</div>
              <div className="text-[11px] text-muted-foreground">Review login, security & config events</div>
            </div>
          </button>
        </div>
      </div>

      {/* Charts: User Role Distribution & Audit Event Breakdown */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <h3 className="text-sm font-bold text-foreground mb-4">Registered Accounts by Role</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={roleBreakdown}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="role" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <h3 className="text-sm font-bold text-foreground mb-4">System Audit Events by Category</h3>
          <div className="h-60 flex items-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={auditBreakdown} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                  {auditBreakdown.map((entry, idx) => (
                    <Cell key={`cell-${idx}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Audit Events */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h3 className="text-sm font-bold text-foreground">Latest System & Security Activity</h3>
          <button
            onClick={() => navigate("/superadmin/logs")}
            className="text-xs font-semibold text-primary hover:underline cursor-pointer"
          >
            View All Logs →
          </button>
        </div>

        <div className="divide-y divide-border/60">
          {recentLogs.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">No recent activity recorded yet.</p>
          ) : (
            recentLogs.map((log) => (
              <div key={log.id} className="flex items-center justify-between py-2.5 gap-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  {log.severity === "warning" ? (
                    <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                  ) : (
                    <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
                  )}
                  <span className="font-semibold text-foreground shrink-0">{log.user}</span>
                  <span className="text-muted-foreground truncate">{log.action}</span>
                </div>
                <span className="text-[11px] text-muted-foreground shrink-0">{log.time}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
