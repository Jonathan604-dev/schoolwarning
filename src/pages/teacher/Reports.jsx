import { useEffect, useState, useMemo, useCallback } from "react";
import {
  FileText,
  Download,
  RefreshCw,
  Lock,
  BookOpen,
  Wifi,
  WifiOff,
  Search,
  X,
  Printer,
  Users,
  Clock,
  TrendingUp,
  ShieldAlert,
  Filter,
} from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useStudentStore } from "@/stores/studentStore";
import { useModuleStore } from "@/stores/moduleStore";
import { useAuthStore } from "@/stores/authStore";
import { studentAPI, settingsAPI } from "@/lib/api";
import { socket } from "@/lib/socket";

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

function csvCell(val) {
  return `"${String(val ?? "").replace(/"/g, '""')}"`;
}

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getParentChannels(s) {
  const names = [s.fatherName, s.motherName].filter(Boolean);
  const displayNames = names.length > 0 ? names.join(" & ") : s.parentName || "";
  const phones = Array.from(
    new Set([s.fatherPhone, s.motherPhone, s.parentPhone].filter(Boolean))
  );
  const emails = Array.from(
    new Set([s.fatherEmail, s.motherEmail, s.parentEmail].filter(Boolean))
  );
  return { displayNames, phones, emails };
}

function ReportsSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Loading reports workspace">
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
        <div className="h-9 w-full sm:w-72 rounded-md bg-muted" />
        <div className="flex gap-2">
          <div className="h-9 w-48 rounded-md bg-muted" />
          <div className="h-9 w-36 rounded-md bg-muted" />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div className="h-4 w-32 rounded bg-muted" />
            <div className="h-5 w-48 rounded bg-muted" />
            <div className="h-10 w-full rounded bg-muted" />
            <div className="h-9 w-36 ml-auto rounded-md bg-muted" />
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-border bg-card p-5 space-y-3">
        <div className="h-5 w-56 rounded bg-muted" />
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="grid grid-cols-6 gap-4 py-2">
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

export default function TeacherReports() {
  const user = useAuthStore((s) => s.user);
  const uid = user?.id || "anon";
  const settingsKey = `GSN_settings_cache_${uid}`;
  const interventionsKey = `GSN_interventions_cache_${uid}`;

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

  const [interventions, setInterventions] = useState(
    () => readCached(interventionsKey) || []
  );
  const [thresholds, setThresholds] = useState(() => readCached(settingsKey));
  const [auxLoading, setAuxLoading] = useState(
    () => !readCached(interventionsKey) || !readCached(settingsKey)
  );
  const [refreshingAux, setRefreshingAux] = useState(false);
  const [socketConnected, setSocketConnected] = useState(() => Boolean(socket.connected));

  // Report Filters
  const [selectedModule, setSelectedModule] = useState("all");
  const [riskFilter, setRiskFilter] = useState("all");
  const [search, setSearch] = useState("");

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

      if (silent) setRefreshingAux(true);
      else setAuxLoading(true);

      try {
        const [intRes, cfgRes] = await Promise.all([
          studentAPI.getRecentInterventions().catch(() => null),
          settingsAPI.get().catch(() => null),
        ]);

        if (intRes?.success && Array.isArray(intRes.interventions)) {
          setInterventions(intRes.interventions);
          writeCached(interventionsKey, intRes.interventions);
        }

        if (cfgRes?.success && cfgRes.settings) {
          const next = {
            attendanceLimit: Number(cfgRes.settings.attendanceLimit),
            gpaWarningLimit: Number(cfgRes.settings.gpaWarningLimit),
          };
          setThresholds(next);
          writeCached(settingsKey, next);
        }
      } catch (err) {
        if (!silent) {
          toast.error(err?.message || "Failed to load report metadata.");
        }
      } finally {
        setAuxLoading(false);
        setRefreshingAux(false);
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

  const moduleById = useMemo(() => {
    const map = new Map();
    modules.forEach((m) => map.set(m.id, m));
    return map;
  }, [modules]);

  const activeModuleObj = useMemo(
    () => (selectedModule === "all" ? null : moduleById.get(selectedModule) || null),
    [selectedModule, moduleById]
  );

  const studentBelongsToModule = useCallback((s, modId) => {
    if (s.moduleId === modId) return true;
    return Array.isArray(s.enrolledModuleIds) && s.enrolledModuleIds.includes(modId);
  }, []);

  const scopedStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      const matchesMod =
        selectedModule === "all" || studentBelongsToModule(s, selectedModule);
      const matchesRisk =
        riskFilter === "all" ||
        String(s.riskLevel || "").toLowerCase() === riskFilter.toLowerCase();
      const { displayNames, phones, emails } = getParentChannels(s);
      const matchesSearch =
        !q ||
        s.name?.toLowerCase().includes(q) ||
        (s.regNo || "").toLowerCase().includes(q) ||
        (s.email || "").toLowerCase().includes(q) ||
        displayNames.toLowerCase().includes(q) ||
        phones.some((p) => p.toLowerCase().includes(q)) ||
        emails.some((em) => em.toLowerCase().includes(q));
      return matchesMod && matchesRisk && matchesSearch;
    });
  }, [students, selectedModule, riskFilter, search, studentBelongsToModule]);

  const scopedStudentIds = useMemo(
    () => new Set(scopedStudents.map((s) => s.id)),
    [scopedStudents]
  );

  const scopedInterventions = useMemo(
    () => interventions.filter((inv) => scopedStudentIds.has(inv.studentId)),
    [interventions, scopedStudentIds]
  );

  const metrics = useMemo(() => {
    const total = scopedStudents.length;
    if (total === 0) {
      return {
        total: 0,
        avgAttendance: 0,
        avgGrade: 0,
        atRiskCount: 0,
        interventionsCount: scopedInterventions.length,
      };
    }
    const avgAttendance = Math.round(
      scopedStudents.reduce((acc, s) => acc + Number(s.attendance ?? 0), 0) / total
    );
    const avgGrade = Math.round(
      scopedStudents.reduce((acc, s) => acc + Number(s.avgGrade ?? 0), 0) / total
    );
    const atRiskCount = scopedStudents.filter((s) => s.riskLevel !== "Low").length;
    return {
      total,
      avgAttendance,
      avgGrade,
      atRiskCount,
      interventionsCount: scopedInterventions.length,
    };
  }, [scopedStudents, scopedInterventions.length]);

  const resolveSubjectLabel = (s) => {
    const mod = moduleById.get(selectedModule !== "all" ? selectedModule : s.moduleId);
    if (mod) return `${mod.code} — ${mod.name}`;
    if (s.courseCode && s.courseName) return `${s.courseCode} — ${s.courseName}`;
    return s.courseName || "";
  };

  const exportRosterCsv = () => {
    if (scopedStudents.length === 0) {
      toast.error("No student records match the current report filters.");
      return;
    }

    const header = [
      "Reg No",
      "Student Name",
      "Class Level",
      "Class / Subject",
      "Attendance (%)",
      "CAT Mark",
      "Exam Mark",
      "Average Marks (%)",
      "Risk Level",
      "Parents / Guardians",
      "Parent Phones",
      "Parent Emails",
    ]
      .map(csvCell)
      .join(",");

    const rows = scopedStudents.map((s) => {
      const { displayNames, phones, emails } = getParentChannels(s);
      return [
        s.regNo || s.id,
        s.name,
        s.level || "",
        resolveSubjectLabel(s),
        s.attendance ?? 0,
        s.cat ?? 0,
        s.exam ?? 0,
        s.avgGrade ?? 0,
        s.riskLevel || "",
        displayNames,
        phones.join(" / "),
        emails.join("; "),
      ]
        .map(csvCell)
        .join(",");
    });

    const slug = activeModuleObj ? activeModuleObj.code : "all-classes";
    const blob = new Blob([[header, ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `GSN_Class_Report_${slug}_${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${scopedStudents.length} student records to CSV.`);
  };

  const exportWarningsCsv = () => {
    const flagged = scopedStudents.filter((s) => s.riskLevel !== "Low");
    if (flagged.length === 0 && scopedInterventions.length === 0) {
      toast.error("No flagged early warnings or interventions in the current scope.");
      return;
    }

    const header = [
      "Record Type",
      "Date",
      "Reg No",
      "Student Name",
      "Class",
      "Risk / Status",
      "Attendance (%)",
      "Average (%)",
      "Details / Action Note",
      "Recorded By",
    ]
      .map(csvCell)
      .join(",");

    const flagRows = flagged.map((s) =>
      [
        "Early Warning",
        s.warningReviewedAt || new Date().toISOString().slice(0, 10),
        s.regNo || s.id,
        s.name,
        `${s.level || ""} ${resolveSubjectLabel(s)}`.trim(),
        `${s.riskLevel} Risk (${s.warningReviewed ? "Reviewed" : "Pending"})`,
        s.attendance ?? 0,
        s.avgGrade ?? 0,
        s.aiDescription || "",
        s.warningReviewedBy || user?.name || "",
      ]
        .map(csvCell)
        .join(",")
    );

    const invRows = scopedInterventions.map((inv) => {
      const stu = scopedStudents.find((x) => x.id === inv.studentId);
      return [
        inv.type || "Intervention",
        inv.date || "",
        stu?.regNo || inv.studentId,
        inv.studentName || stu?.name || "",
        stu ? resolveSubjectLabel(stu) : "",
        inv.status || "",
        stu?.attendance ?? "",
        stu?.avgGrade ?? "",
        inv.note || "",
        inv.teacherName || "",
      ]
        .map(csvCell)
        .join(",");
    });

    const slug = activeModuleObj ? activeModuleObj.code : "all-classes";
    const blob = new Blob([[header, ...flagRows, ...invRows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `GSN_Warnings_FollowUps_${slug}_${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(
      `Exported ${flagRows.length} warnings and ${invRows.length} follow-up logs.`
    );
  };

  const printReport = () => {
    if (scopedStudents.length === 0) {
      toast.error("No student records match the current report filters.");
      return;
    }

    const scopeTitle = activeModuleObj
      ? `${activeModuleObj.code} — ${activeModuleObj.name} (${activeModuleObj.level})`
      : `All Assigned Classes (${modules.length})`;
    const thresholdsText = thresholds
      ? `Policy Limits: Attendance ≥ ${thresholds.attendanceLimit}% • Pass Marks ≥ ${thresholds.gpaWarningLimit}%`
      : "";

    const rowsHtml = scopedStudents
      .map((s) => {
        const { phones } = getParentChannels(s);
        return `
          <tr>
            <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-family:monospace;">${escapeHtml(s.regNo || s.id)}</td>
            <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-weight:600;">${escapeHtml(s.name)}</td>
            <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(s.level || "")} ${escapeHtml(resolveSubjectLabel(s))}</td>
            <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:center;">${escapeHtml(s.attendance ?? 0)}%</td>
            <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:center;">${escapeHtml(s.avgGrade ?? 0)}% (${escapeHtml(s.cat ?? 0)}+${escapeHtml(s.exam ?? 0)})</td>
            <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:center;">${escapeHtml(s.riskLevel || "")}</td>
            <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(phones.join(" / ") || "—")}</td>
          </tr>`;
      })
      .join("");

    const reportHtml = `
      <!doctype html>
      <html>
        <head>
          <title>G.S. Nyagatare — Class Report</title>
        </head>
        <body style="font-family:Arial,sans-serif;padding:24px;color:#0f172a;">
          <h1 style="margin:0 0 4px 0;color:#1e3a8a;font-size:20px;">G.S. NYAGATARE — Teacher Class &amp; Subject Report</h1>
          <p style="margin:0 0 6px 0;font-size:12px;color:#334155;">
            <strong>Teacher:</strong> ${escapeHtml(user?.name || "")} &bull;
            <strong>Scope:</strong> ${escapeHtml(scopeTitle)} &bull;
            <strong>Generated:</strong> ${escapeHtml(new Date().toLocaleString())}
          </p>
          <p style="margin:0 0 14px 0;font-size:11px;color:#64748b;">
            Students: ${metrics.total} &bull; Avg Attendance: ${metrics.avgAttendance}% &bull; Avg Marks: ${metrics.avgGrade}% &bull; At-Risk Warnings: ${metrics.atRiskCount}
            ${thresholdsText ? ` &bull; ${escapeHtml(thresholdsText)}` : ""}
          </p>
          <table style="width:100%;border-collapse:collapse;font-size:11px;">
            <thead>
              <tr style="background:#f1f5f9;text-align:left;">
                <th style="padding:8px;border-bottom:2px solid #cbd5e1;">Reg No</th>
                <th style="padding:8px;border-bottom:2px solid #cbd5e1;">Student</th>
                <th style="padding:8px;border-bottom:2px solid #cbd5e1;">Class / Subject</th>
                <th style="padding:8px;border-bottom:2px solid #cbd5e1;text-align:center;">Attendance</th>
                <th style="padding:8px;border-bottom:2px solid #cbd5e1;text-align:center;">Marks (CAT+Exam)</th>
                <th style="padding:8px;border-bottom:2px solid #cbd5e1;text-align:center;">Risk</th>
                <th style="padding:8px;border-bottom:2px solid #cbd5e1;">Parent Phones</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>`;

    const popup = window.open("", "_blank", "width=1024,height=720");
    if (popup) {
      popup.document.open();
      popup.document.write(reportHtml);
      popup.document.close();
      popup.focus();
      setTimeout(() => popup.print(), 250);
    } else {
      window.print();
    }
  };

  const isInitialLoading =
    (studentsLoading || modulesLoading || auxLoading) &&
    students.length === 0 &&
    modules.length === 0;
  const isRefreshing =
    studentsRefreshing || modulesRefreshing || refreshingAux;

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Assigned Class &amp; Subject Reports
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
            Generate attendance, marks, warning, and guardian contact exports from live database records.
          </p>
        </div>

        <button
          type="button"
          onClick={() => syncAll({ silent: true, bustCache: true })}
          disabled={isRefreshing}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50 cursor-pointer self-start sm:self-center"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-xs text-muted-foreground">
        <Lock className="h-4 w-4 text-primary shrink-0" />
        <span>
          <strong className="text-foreground">Scoped Reports:</strong> Exports include only learners and interventions in your assigned classes
          {thresholds
            ? ` using live policy thresholds (Attendance ≥ ${thresholds.attendanceLimit}%, Marks ≥ ${thresholds.gpaWarningLimit}%).`
            : "."}
        </span>
      </div>

      {isInitialLoading ? (
        <ReportsSkeleton />
      ) : (
        <>
          {/* Live Report Summary KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Students in Scope
                </span>
                <Users className="h-4 w-4 text-primary" />
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-foreground">
                {metrics.total}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                {activeModuleObj ? `${activeModuleObj.code} roster` : `Across ${modules.length} classes`}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Avg Attendance
                </span>
                <Clock className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-foreground">
                {metrics.avgAttendance}%
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                {thresholds ? `Target: ${thresholds.attendanceLimit}%` : "Live class mean"}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Avg Marks Index
                </span>
                <TrendingUp className="h-4 w-4 text-blue-600" />
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-foreground">
                {metrics.avgGrade}%
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                {thresholds ? `Pass limit: ${thresholds.gpaWarningLimit}%` : "CAT + Exam mean"}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Flagged &amp; Follow-Ups
                </span>
                <ShieldAlert className="h-4 w-4 text-[color:var(--risk-high)]" />
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-[color:var(--risk-high)]">
                {metrics.atRiskCount}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                {metrics.interventionsCount} logged follow-ups
              </div>
            </div>
          </div>

          {/* Filters */}
          <div className="rounded-xl border border-border bg-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Filter preview & exports by student, Reg No, or parent..."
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
                <BookOpen className="h-4 w-4 text-primary" />
                <select
                  aria-label="Select class for report"
                  value={selectedModule}
                  onChange={(e) => setSelectedModule(e.target.value)}
                  className="rounded-md border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground"
                >
                  <option value="all">All My Assigned Classes ({modules.length})</option>
                  {modules.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} &mdash; {m.name} ({m.level})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <Filter className="h-4 w-4 text-muted-foreground" />
                <select
                  aria-label="Filter report by risk level"
                  value={riskFilter}
                  onChange={(e) => setRiskFilter(e.target.value)}
                  className="rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  <option value="all">All Risk Levels</option>
                  <option value="High">High Risk</option>
                  <option value="Medium">Medium Risk</option>
                  <option value="Low">Low Risk</option>
                </select>
              </div>
            </div>
          </div>

          {/* Export Action Cards */}
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-primary">
                  <Printer className="h-5 w-5" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Printable PDF Report
                  </span>
                </div>
                <h3 className="text-base font-bold text-foreground">
                  Class Attendance &amp; Marks Sheet
                </h3>
                <p className="text-xs text-muted-foreground">
                  Formatted printable report for {scopedStudents.length} learner
                  {scopedStudents.length === 1 ? "" : "s"} with policy thresholds and parent contacts.
                </p>
              </div>
              <button
                type="button"
                disabled={scopedStudents.length === 0}
                onClick={printReport}
                className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer self-end"
              >
                <Printer className="h-3.5 w-3.5" /> Print / Save PDF
              </button>
            </div>

            <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-emerald-600">
                  <FileText className="h-5 w-5" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    CSV Spreadsheet
                  </span>
                </div>
                <h3 className="text-base font-bold text-foreground">
                  Roster, Marks &amp; Dual-Parent Export
                </h3>
                <p className="text-xs text-muted-foreground">
                  Includes attendance %, CAT + exam scores, risk level, and linked father &amp; mother phone/email contacts.
                </p>
              </div>
              <button
                type="button"
                disabled={scopedStudents.length === 0}
                onClick={exportRosterCsv}
                className="inline-flex h-9 items-center gap-2 rounded-md bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer self-end"
              >
                <Download className="h-3.5 w-3.5" /> Download Roster CSV
              </button>
            </div>

            <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-amber-600">
                  <ShieldAlert className="h-5 w-5" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Intervention &amp; Risk Log
                  </span>
                </div>
                <h3 className="text-base font-bold text-foreground">
                  Early Warnings &amp; Follow-Ups CSV
                </h3>
                <p className="text-xs text-muted-foreground">
                  Exports {metrics.atRiskCount} flagged learner{metrics.atRiskCount === 1 ? "" : "s"} and{" "}
                  {metrics.interventionsCount} recorded teacher intervention
                  {metrics.interventionsCount === 1 ? "" : "s"}.
                </p>
              </div>
              <button
                type="button"
                disabled={metrics.atRiskCount === 0 && metrics.interventionsCount === 0}
                onClick={exportWarningsCsv}
                className="inline-flex h-9 items-center gap-2 rounded-md bg-amber-600 px-4 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer self-end"
              >
                <Download className="h-3.5 w-3.5" /> Export Warnings CSV
              </button>
            </div>
          </div>

          {/* Live On-Screen Report Preview Table */}
          <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
              <h2 className="text-sm font-bold text-foreground">
                Live Report Data Preview ({scopedStudents.length})
              </h2>
              <span className="text-[11px] text-muted-foreground">
                Matches exact rows included in PDF &amp; CSV exports
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-border text-xs">
                <thead className="bg-muted/30">
                  <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                    <th className="px-4 py-3 font-semibold">Student</th>
                    <th className="px-4 py-3 font-semibold">Class / Subject</th>
                    <th className="px-4 py-3 text-center font-semibold">Attendance</th>
                    <th className="px-4 py-3 text-center font-semibold">CAT + Exam</th>
                    <th className="px-4 py-3 text-center font-semibold">Risk</th>
                    <th className="px-4 py-3 font-semibold">Parent Contacts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {scopedStudents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-muted-foreground">
                        No students matched the selected report filters.
                      </td>
                    </tr>
                  ) : (
                    scopedStudents.map((s) => {
                      const { displayNames, phones, emails } = getParentChannels(s);
                      return (
                        <tr key={s.id} className="hover:bg-accent/20">
                          <td className="px-4 py-3">
                            <Link
                              to={`/teacher/student-performance/${s.id}`}
                              className="font-semibold text-foreground hover:text-primary hover:underline"
                            >
                              {s.name}
                            </Link>
                            <div className="text-[11px] font-mono text-muted-foreground">
                              {s.regNo || s.id}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {resolveSubjectLabel(s) || "—"}
                            {s.level ? ` (${s.level})` : ""}
                          </td>
                          <td className="px-4 py-3 text-center font-bold text-foreground">
                            {s.attendance ?? 0}%
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span className="font-bold text-foreground">{s.avgGrade ?? 0}%</span>
                            <div className="text-[10px] text-muted-foreground">
                              {s.cat ?? 0} + {s.exam ?? 0}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                s.riskLevel === "High"
                                  ? "bg-[color:var(--risk-high)]/15 text-[color:var(--risk-high)]"
                                  : s.riskLevel === "Medium"
                                    ? "bg-[color:var(--risk-medium)]/15 text-[color:var(--risk-medium)]"
                                    : "bg-[color:var(--risk-low)]/15 text-[color:var(--risk-low)]"
                              }`}
                            >
                              {s.riskLevel}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            <div className="text-foreground font-medium">
                              {displayNames || "No guardian linked"}
                            </div>
                            <div className="text-[11px]">
                              {[phones.join(" / "), emails.join(", ")].filter(Boolean).join(" • ") || "—"}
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
        </>
      )}
    </div>
  );
}
