import { useEffect, useState, useCallback } from "react";
import { ScrollText, Search, Shield, Clock, RefreshCw, Trash2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { logsAPI } from "@/lib/api";

export default function Logs() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const result = await logsAPI.getAll({ role: roleFilter, category: categoryFilter, search });
      if (result?.success) {
        setLogs(result.logs || []);
      }
    } catch (err) {
      toast.error("Failed to fetch audit logs: " + err.message);
    } finally {
      setLoading(false);
    }
  }, [roleFilter, categoryFilter, search]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  useEffect(() => {
    const onDbChange = () => loadLogs();
    window.addEventListener("GSN_db_change", onDbChange);
    return () => window.removeEventListener("GSN_db_change", onDbChange);
  }, [loadLogs]);

  const handleClear = async () => {
    try {
      const res = await logsAPI.clear();
      if (res?.success) {
        toast.info("Archived audit log entries cleared.");
        loadLogs();
      }
    } catch (err) {
      toast.error("Failed to clear logs: " + err.message);
    }
  };

  const categoryColor = (cat) => {
    switch (String(cat || "").toUpperCase()) {
      case "SECURITY":
        return "bg-amber-500/10 text-amber-600 border-amber-500/20";
      case "USER_MANAGEMENT":
        return "bg-blue-500/10 text-blue-600 border-blue-500/20";
      case "SETTINGS":
        return "bg-purple-500/10 text-purple-600 border-purple-500/20";
      case "NOTIFICATIONS":
        return "bg-emerald-500/10 text-emerald-600 border-emerald-500/20";
      default:
        return "bg-muted text-muted-foreground border-border";
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">System Activity & Audit Logs</h1>
          <p className="text-sm text-muted-foreground">
            Real-time security audit trail of sign-ins, account changes, password resets, role updates, and gateway diagnostics.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={loadLogs}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-border bg-card px-3.5 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh Logs
          </button>
          <button
            onClick={handleClear}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3.5 text-xs font-semibold text-destructive hover:bg-destructive/20 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear History
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-border bg-card p-4 shadow-sm">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search actor, action, or category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-md border border-border bg-background pl-9 pr-3 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">All Categories</option>
            <option value="AUTH">Authentication</option>
            <option value="USER_MANAGEMENT">User Management</option>
            <option value="SECURITY">Security & Access</option>
            <option value="SETTINGS">System Settings</option>
            <option value="NOTIFICATIONS">SMS & Email Gateway</option>
          </select>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">All Roles</option>
            <option value="SUPER_ADMIN">System Admin</option>
            <option value="CAMPUS_ADMIN">School Admin</option>
            <option value="TEACHER">Teacher</option>
          </select>
        </div>
      </div>

      {/* Logs Feed */}
      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="divide-y divide-border/60">
          {logs.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground space-y-2">
              <ScrollText className="h-8 w-8 mx-auto opacity-30" />
              <p className="text-sm">{loading ? "Loading audit logs..." : "No audit trail entries matched your filters."}</p>
            </div>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="flex items-start gap-4 p-4 hover:bg-muted/20 transition-colors">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    log.severity === "warning" ? "bg-amber-500/10 text-amber-600" : "bg-primary/10 text-primary"
                  }`}
                >
                  {log.severity === "warning" ? <AlertTriangle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-foreground">{log.user}</span>
                      <span className="rounded border border-border bg-muted px-2 py-0.5 text-[10px] font-bold uppercase text-muted-foreground">
                        {log.role}
                      </span>
                      <span className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${categoryColor(log.category)}`}>
                        {log.category || "SYSTEM"}
                      </span>
                    </div>
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="h-3 w-3" /> {log.time}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{log.action}</p>
                </div>
                <div className="hidden sm:flex items-center gap-1 text-[11px] font-mono text-muted-foreground shrink-0">
                  <Shield className="h-3 w-3" /> {log.ipAddress || "127.0.0.1"}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
