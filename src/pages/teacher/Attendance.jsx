import { useState, useEffect, useMemo, useCallback } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  Check,
  X,
  Save,
  Calendar,
  BookOpen,
  Plus,
  Search,
  AlertTriangle,
  Clock,
  ShieldCheck,
  Loader2,
  History,
  RefreshCw,
  Wifi,
  WifiOff,
  CheckCheck,
  Download,
  Printer,
  Trash2,
  Grid3X3,
  ListChecks,
  Eraser,
  FileText,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useModuleStore } from "@/stores/moduleStore";
import { useAuthStore } from "@/stores/authStore";
import { studentAPI, attendanceAPI, settingsAPI } from "@/lib/api";
import { socket } from "@/lib/socket";
import { toast } from "sonner";

const MONTHS = [
  { num: 1, short: "Jan", full: "January" },
  { num: 2, short: "Feb", full: "February" },
  { num: 3, short: "Mar", full: "March" },
  { num: 4, short: "Apr", full: "April" },
  { num: 5, short: "May", full: "May" },
  { num: 6, short: "Jun", full: "June" },
  { num: 7, short: "Jul", full: "July" },
  { num: 8, short: "Aug", full: "August" },
  { num: 9, short: "Sep", full: "September" },
  { num: 10, short: "Oct", full: "October" },
  { num: 11, short: "Nov", full: "November" },
  { num: 12, short: "Dec", full: "December" },
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const STATUS_OPTIONS = [
  { key: "present", label: "Present", code: "✓", tone: "bg-emerald-500/15 text-emerald-700 border-emerald-500/40" },
  { key: "absent", label: "Absent", code: "✕", tone: "bg-red-500/15 text-red-700 border-red-500/40" },
  { key: "late", label: "Late", code: "L", tone: "bg-amber-500/15 text-amber-700 border-amber-500/40" },
  { key: "excused", label: "Excused", code: "E", tone: "bg-blue-500/15 text-blue-700 border-blue-500/40" },
];

const BRUSH_MODES = [
  { key: "smart", label: "Smart Tick (✓ ↔ ✕)" },
  { key: "present", label: "Present (✓)" },
  { key: "absent", label: "Absent (✕)" },
  { key: "late", label: "Late (L)" },
  { key: "excused", label: "Excused (E)" },
  { key: "clear", label: "Clear" },
];

const ATT_CACHE_TTL_MS = 60 * 1000;

function readAttCache(key) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.ts && Date.now() - parsed.ts < ATT_CACHE_TTL_MS && parsed.data) {
      return parsed.data;
    }
  } catch {
    // ignore
  }
  return null;
}

function writeAttCache(key, data) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // ignore
  }
}

function csvCell(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getWeekDaysForDate(dateStr, includeWeekends = false) {
  const parts = String(dateStr || "").split("-").map(Number);
  const base =
    parts.length === 3 && parts.every((n) => Number.isFinite(n))
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  const dow = base.getDay();
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() + mondayOffset);
  const daysCount = includeWeekends ? 7 : 5;
  const list = [];
  for (let i = 0; i < daysCount; i += 1) {
    const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const iso = `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
    list.push({
      dateStr: iso,
      weekday: WEEKDAYS[dt.getDay()],
      shortLabel: `${WEEKDAYS[dt.getDay()]} ${pad2(dt.getDate())}/${pad2(dt.getMonth() + 1)}`,
    });
  }
  return list;
}

function openPrintHtml(html) {
  const popup = window.open("", "_blank", "width=1100,height=780");
  if (popup) {
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    popup.focus();
    setTimeout(() => popup.print(), 250);
  } else {
    toast.error("Please allow pop-ups in your browser to open the PDF print view.");
  }
}

function buildMonthDays(year, month, includeWeekends) {
  const daysInMonth = new Date(year, month, 0).getDate();
  const list = [];
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dt = new Date(year, month - 1, d);
    const dow = dt.getDay();
    if (!includeWeekends && (dow === 0 || dow === 6)) continue;
    const dateStr = `${year}-${pad2(month)}-${pad2(d)}`;
    list.push({
      day: d,
      dateStr,
      weekday: WEEKDAYS[dow],
      isWeekend: dow === 0 || dow === 6,
    });
  }
  return list;
}

function calculateWeightedRate(statuses = []) {
  if (!statuses.length) return null;
  let weighted = 0;
  statuses.forEach((st) => {
    if (st === "present" || st === "excused") weighted += 1;
    else if (st === "late") weighted += 0.75;
  });
  return Math.round((weighted / statuses.length) * 100);
}

function AttendanceSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-label="Loading attendance register">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-20 rounded-xl border border-border bg-card p-4 space-y-2">
            <div className="h-3 w-24 rounded bg-muted" />
            <div className="h-6 w-14 rounded bg-muted" />
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        {[1, 2, 3, 4, 5].map((r) => (
          <div key={r} className="h-11 rounded-lg bg-muted/50" />
        ))}
      </div>
    </div>
  );
}

export default function Attendance() {
  const [searchParams] = useSearchParams();
  const { modules, fetchModules } = useModuleStore();
  const user = useAuthStore((s) => s.user);

  const today = useMemo(() => new Date(), []);
  const todayIso = useMemo(
    () => `${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}`,
    [today]
  );

  const [selectedModule, setSelectedModule] = useState("");
  const [selectedYear, setSelectedYear] = useState(() => today.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(() => today.getMonth() + 1);
  const [viewMode, setViewMode] = useState("monthly"); // "monthly" | "daily"
  const [brushMode, setBrushMode] = useState("smart");
  const [includeWeekends, setIncludeWeekends] = useState(false);

  const [students, setStudents] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [historyLog, setHistoryLog] = useState([]);
  const [dateAttendance, setDateAttendance] = useState({}); // { [dateStr]: { [studentId]: status } }
  const [sessionEdits, setSessionEdits] = useState({}); // { [sessionId]: { [studentId]: status } }
  const [dirtyDates, setDirtyDates] = useState(() => new Set());

  // Daily mode states
  const [activeDate, setActiveDate] = useState(todayIso);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [dailyNote, setDailyNote] = useState("");
  const [showAddSession, setShowAddSession] = useState(false);
  const [newSessionName, setNewSessionName] = useState("");
  const [newSessionDate, setNewSessionDate] = useState(todayIso);

  const [attendanceLimit, setAttendanceLimit] = useState(80);
  const [repeatedAbsenceDays, setRepeatedAbsenceDays] = useState(3);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [creatingSession, setCreatingSession] = useState(false);
  const [deletingSessionId, setDeletingSessionId] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [historyScope, setHistoryScope] = useState("month"); // "month" | "all"
  const [reportDate, setReportDate] = useState(todayIso);
  const [showPresentNames, setShowPresentNames] = useState(false);
  const [justSavedReport, setJustSavedReport] = useState(false);
  const [lastNotificationReport, setLastNotificationReport] = useState(null);
  const [socketConnected, setSocketConnected] = useState(() => Boolean(socket.connected));

  useEffect(() => {
    fetchModules();
    settingsAPI
      .get()
      .then((res) => {
        if (res?.settings?.attendanceLimit) setAttendanceLimit(Number(res.settings.attendanceLimit));
        if (res?.settings?.repeatedAbsenceDays) setRepeatedAbsenceDays(Number(res.settings.repeatedAbsenceDays));
      })
      .catch(() => {});
  }, [fetchModules]);

  useEffect(() => {
    const requestedMod = searchParams.get("moduleId");
    if (modules.length > 0 && !selectedModule) {
      const matched = requestedMod && modules.some((m) => m.id === requestedMod);
      setSelectedModule(matched ? requestedMod : modules[0].id);
    }
  }, [modules, selectedModule, searchParams]);

  const applyAttendancePayload = useCallback(({ activeSessionsList, studentRows, registerMap, history }) => {
    setSessions(activeSessionsList);
    setHistoryLog(history);
    setStudents(
      studentRows.map((s) => ({
        id: s.id,
        name: s.name,
        regNo: s.regNo,
        email: s.email,
        parentPhone: s.fatherPhone || s.motherPhone || s.parentPhone || "",
        dbAttendance: s.attendance,
        attendanceRecorded: s.attendanceRecorded !== false,
        missedDays: Number(s.missedDays || 0),
        sessionHistory: { ...(registerMap[s.id] || {}) },
      }))
    );

    // Index saved attendance by date (YYYY-MM-DD -> { studentId: status }) for fast monthly grid rendering
    const byDate = {};
    const sessionById = new Map(activeSessionsList.map((sess) => [sess.id, sess]));
    history.forEach((rec) => {
      const sess = sessionById.get(rec.sessionId);
      const dStr = sess?.date || (rec.updatedAt ? String(rec.updatedAt).slice(0, 10) : "");
      if (!dStr) return;
      if (!byDate[dStr]) byDate[dStr] = {};
      Object.entries(rec.attendanceMap || {}).forEach(([stuId, st]) => {
        if (st) byDate[dStr][stuId] = st;
      });
    });
    setDateAttendance(byDate);
    setSessionEdits({});
    setDirtyDates(new Set());

    setSelectedSessionId((prev) => {
      if (prev && activeSessionsList.some((x) => x.id === prev)) return prev;
      return activeSessionsList.length > 0 ? activeSessionsList[activeSessionsList.length - 1].id : "";
    });
  }, []);

  const syncModuleRosterAndSessions = useCallback(
    async (modId, { silent = false, bustCache = false } = {}) => {
      if (!modId) return;
      const cacheKey = `GSN_att_cache_${user?.id || "anon"}_${modId}`;
      if (bustCache) {
        try {
          sessionStorage.removeItem(cacheKey);
        } catch {
          // ignore
        }
      }

      const cached = bustCache ? null : readAttCache(cacheKey);
      if (cached) {
        applyAttendancePayload(cached);
        setLoading(false);
      }

      if (!silent && !cached) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      try {
        const [sessionRes, res, regRes] = await Promise.all([
          attendanceAPI.getSessions(modId),
          studentAPI.getAll({ moduleId: modId }),
          attendanceAPI.getRegister(modId),
        ]);

        const payload = {
          activeSessionsList: sessionRes?.sessions || [],
          studentRows: res?.success && Array.isArray(res.students) ? res.students : [],
          registerMap: regRes?.register || {},
          history: Array.isArray(regRes?.history) ? regRes.history : [],
        };

        writeAttCache(cacheKey, payload);
        applyAttendancePayload(payload);
      } catch (err) {
        toast.error("Failed to load attendance register: " + err.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.id, applyAttendancePayload]
  );

  useEffect(() => {
    if (selectedModule) {
      syncModuleRosterAndSessions(selectedModule);
    }
  }, [selectedModule, syncModuleRosterAndSessions]);

  useEffect(() => {
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    const onDbChange = (e) => {
      const t = e?.detail?.type;
      if (
        selectedModule &&
        (t === "attendance_change" || t === "student_change" || t === "module_change" || t === "settings_change")
      ) {
        syncModuleRosterAndSessions(selectedModule, { silent: true, bustCache: true });
      }
      if (t === "settings_change") {
        settingsAPI
          .get()
          .then((res) => {
            if (res?.settings?.attendanceLimit) setAttendanceLimit(Number(res.settings.attendanceLimit));
            if (res?.settings?.repeatedAbsenceDays) setRepeatedAbsenceDays(Number(res.settings.repeatedAbsenceDays));
          })
          .catch(() => {});
      }
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    window.addEventListener("GSN_db_change", onDbChange);
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      window.removeEventListener("GSN_db_change", onDbChange);
    };
  }, [selectedModule, syncModuleRosterAndSessions]);

  const monthPrefix = useMemo(() => `${selectedYear}-${pad2(selectedMonth)}`, [selectedYear, selectedMonth]);
  const monthMeta = useMemo(
    () => MONTHS.find((m) => m.num === selectedMonth) || MONTHS[0],
    [selectedMonth]
  );
  const monthDays = useMemo(
    () => buildMonthDays(selectedYear, selectedMonth, includeWeekends),
    [selectedYear, selectedMonth, includeWeekends]
  );

  const recordedSessionIds = useMemo(
    () => new Set(historyLog.filter((h) => h.moduleId === selectedModule).map((h) => h.sessionId)),
    [historyLog, selectedModule]
  );

  // Count recorded days in each of the 12 months of selectedYear
  const recordedDaysByMonth = useMemo(() => {
    const counts = {};
    const sessionById = new Map(sessions.map((s) => [s.id, s]));
    const dateSetByMonth = {};
    historyLog.forEach((rec) => {
      const sess = sessionById.get(rec.sessionId);
      const dStr = sess?.date || "";
      if (!dStr.startsWith(`${selectedYear}-`)) return;
      const mNum = Number(dStr.slice(5, 7));
      if (!dateSetByMonth[mNum]) dateSetByMonth[mNum] = new Set();
      dateSetByMonth[mNum].add(dStr);
    });
    MONTHS.forEach((m) => {
      counts[m.num] = dateSetByMonth[m.num] ? dateSetByMonth[m.num].size : 0;
    });
    return counts;
  }, [historyLog, sessions, selectedYear]);

  const savedDatesSet = useMemo(() => {
    const set = new Set();
    const sessionById = new Map(sessions.map((s) => [s.id, s]));
    historyLog.forEach((rec) => {
      const sess = sessionById.get(rec.sessionId);
      if (sess?.date) set.add(sess.date);
    });
    return set;
  }, [historyLog, sessions]);

  const getStudentMonthStats = useCallback(
    (studentId) => {
      let present = 0;
      let absent = 0;
      let late = 0;
      let excused = 0;
      const statuses = [];
      Object.entries(dateAttendance).forEach(([dStr, stuMap]) => {
        if (!dStr.startsWith(monthPrefix)) return;
        const st = stuMap?.[studentId];
        if (!st) return;
        statuses.push(st);
        if (st === "present") present += 1;
        else if (st === "absent") absent += 1;
        else if (st === "late") late += 1;
        else if (st === "excused") excused += 1;
      });
      return {
        present,
        absent,
        late,
        excused,
        recordedCount: statuses.length,
        rate: calculateWeightedRate(statuses),
      };
    },
    [dateAttendance, monthPrefix]
  );

  const getOverallRate = useCallback(
    (student) => {
      const statuses = [];
      Object.values(dateAttendance).forEach((stuMap) => {
        const st = stuMap?.[student.id];
        if (st) statuses.push(st);
      });
      if (statuses.length > 0) return calculateWeightedRate(statuses);
      return student.attendanceRecorded ? Math.round(Number(student.dbAttendance || 0)) : null;
    },
    [dateAttendance]
  );

  const getTotalAbsences = useCallback(
    (student) => {
      let abs = 0;
      Object.values(dateAttendance).forEach((stuMap) => {
        if (stuMap?.[student.id] === "absent") abs += 1;
      });
      return Math.max(student.missedDays || 0, abs);
    },
    [dateAttendance]
  );

  const monthSummary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let excused = 0;
    const allStatuses = [];
    Object.entries(dateAttendance).forEach(([dStr, stuMap]) => {
      if (!dStr.startsWith(monthPrefix)) return;
      Object.values(stuMap || {}).forEach((st) => {
        allStatuses.push(st);
        if (st === "present") present += 1;
        else if (st === "absent") absent += 1;
        else if (st === "late") late += 1;
        else if (st === "excused") excused += 1;
      });
    });
    const flagged = students.filter((s) => {
      const rate = getOverallRate(s);
      const abs = getTotalAbsences(s);
      return (rate !== null && rate < attendanceLimit) || abs >= repeatedAbsenceDays;
    }).length;
    return {
      present,
      absent,
      late,
      excused,
      flagged,
      avgRate: calculateWeightedRate(allStatuses),
    };
  }, [dateAttendance, monthPrefix, students, getOverallRate, getTotalAbsences, attendanceLimit, repeatedAbsenceDays]);

  const filteredStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return students.filter((s) => {
      const matchesSearch =
        !q ||
        (s.name || "").toLowerCase().includes(q) ||
        (s.email || "").toLowerCase().includes(q) ||
        (s.regNo || "").toLowerCase().includes(q);
      if (!matchesSearch) return false;

      if (statusFilter === "all") return true;
      if (statusFilter === "at_risk") {
        const rate = getOverallRate(s);
        const abs = getTotalAbsences(s);
        return (rate !== null && rate < attendanceLimit) || abs >= repeatedAbsenceDays;
      }
      const currentDayStatus = dateAttendance[activeDate]?.[s.id] || s.sessionHistory?.[selectedSessionId];
      return currentDayStatus === statusFilter;
    });
  }, [
    students,
    searchTerm,
    statusFilter,
    dateAttendance,
    activeDate,
    selectedSessionId,
    getOverallRate,
    getTotalAbsences,
    attendanceLimit,
    repeatedAbsenceDays,
  ]);

  const handleCellClick = (studentId, dateStr) => {
    setDateAttendance((prev) => {
      const currentDay = { ...(prev[dateStr] || {}) };
      const curr = currentDay[studentId] || null;
      let next = curr;
      if (brushMode === "smart") {
        if (!curr) next = "present";
        else if (curr === "present") next = "absent";
        else if (curr === "absent") next = "late";
        else if (curr === "late") next = "excused";
        else next = null;
      } else if (brushMode === "clear") {
        next = null;
      } else {
        next = curr === brushMode ? null : brushMode;
      }

      if (next) currentDay[studentId] = next;
      else delete currentDay[studentId];

      return { ...prev, [dateStr]: currentDay };
    });
    setDirtyDates((prev) => {
      const next = new Set(prev);
      next.add(dateStr);
      return next;
    });
    setReportDate(dateStr);
    setJustSavedReport(false);
  };

  const handleMarkDayForDate = (dateStr, status) => {
    if (filteredStudents.length === 0) return;
    setDateAttendance((prev) => {
      const currentDay = { ...(prev[dateStr] || {}) };
      filteredStudents.forEach((s) => {
        if (status) currentDay[s.id] = status;
        else delete currentDay[s.id];
      });
      return { ...prev, [dateStr]: currentDay };
    });
    setDirtyDates((prev) => {
      const next = new Set(prev);
      next.add(dateStr);
      return next;
    });
    toast.info(
      status
        ? `Marked ${filteredStudents.length} visible student(s) ${status} for ${dateStr} (click Save to apply).`
        : `Cleared marks for ${dateStr} (click Save to apply).`
    );
  };

  const handleMarkDailyVisible = (dateStr, status) => {
    if (filteredStudents.length === 0) return;
    if (selectedSessionId) {
      const currentSess = sessions.find((s) => s.id === selectedSessionId);
      const dayKey = currentSess?.date || activeDate;
      setSessionEdits((prev) => {
        const nextSessMap = { ...(prev[selectedSessionId] || {}) };
        filteredStudents.forEach((s) => {
          if (status) nextSessMap[s.id] = status;
          else delete nextSessMap[s.id];
        });
        return { ...prev, [selectedSessionId]: nextSessMap };
      });
      setDateAttendance((prev) => {
        const currentDay = { ...(prev[dayKey] || {}) };
        filteredStudents.forEach((s) => {
          if (status) currentDay[s.id] = status;
          else delete currentDay[s.id];
        });
        return { ...prev, [dayKey]: currentDay };
      });
      toast.info(
        status
          ? `Marked ${filteredStudents.length} visible student(s) ${status} for ${currentSess?.name || dayKey} (click Save).`
          : `Cleared marks for ${currentSess?.name || dayKey} (click Save).`
      );
      return;
    }
    handleMarkDayForDate(dateStr, status);
  };

  const handleSaveMonthlyChanges = async () => {
    if (!selectedModule) return;
    const datesToSave = dirtyDates.size > 0 ? Array.from(dirtyDates) : [activeDate];
    const records = datesToSave.map((dateStr) => {
      const matchingSess = sessions.find((s) => s.moduleId === selectedModule && s.date === dateStr);
      return {
        date: dateStr,
        sessionId: matchingSess?.id,
        sessionName: matchingSess?.name || `Roll Call (${dateStr})`,
        attendanceMap: dateAttendance[dateStr] || {},
      };
    });

    if (records.every((r) => Object.keys(r.attendanceMap).length === 0) && !datesToSave.some((d) => savedDatesSet.has(d))) {
      toast.info("Tick at least one student as Present or Absent before saving.");
      return;
    }

    setSaving(true);
    try {
      const res = await attendanceAPI.saveMonthlyRegister({ moduleId: selectedModule, records });
      if (res?.success) {
        toast.success(res.message);
        const latestSaved = [...datesToSave].sort().pop() || activeDate;
        setReportDate(latestSaved);
        setJustSavedReport(true);
        setLastNotificationReport({
          alertsTriggered: Number(res.alertsTriggered || 0),
          summonsTriggered: Number(res.summonsTriggered || 0),
          notifiedStudents: Array.isArray(res.notifiedStudents) ? res.notifiedStudents : [],
        });
        await syncModuleRosterAndSessions(selectedModule, { silent: true, bustCache: true });
      }
    } catch (err) {
      toast.error("Failed to save monthly attendance: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleOpenDayInDailyMode = (dateStr) => {
    setActiveDate(dateStr);
    setReportDate(dateStr);
    setJustSavedReport(false);
    const matchingSess = sessions.find((s) => s.date === dateStr);
    if (matchingSess) {
      setSelectedSessionId(matchingSess.id);
      const hist = historyLog.find((h) => h.sessionId === matchingSess.id);
      setDailyNote(hist?.note || "");
    } else {
      setSelectedSessionId("");
      setDailyNote("");
    }
    setViewMode("daily");
  };

  const handleAddSessionSubmit = async (e) => {
    e.preventDefault();
    if (!selectedModule || !newSessionName.trim()) {
      toast.error("Please enter a session title and ensure a class is selected.");
      return;
    }
    setCreatingSession(true);
    try {
      const res = await attendanceAPI.createSession({
        moduleId: selectedModule,
        name: newSessionName.trim(),
        date: newSessionDate,
      });
      if (res?.success && res.session) {
        const sObj = res.session;
        setSessions((prev) => [...prev, sObj]);
        setSelectedSessionId(sObj.id);
        setActiveDate(sObj.date);
        setNewSessionName("");
        setShowAddSession(false);
        toast.success(`Created attendance session "${sObj.name}" (${sObj.date}).`);
      }
    } catch (err) {
      toast.error("Failed to create session: " + err.message);
    } finally {
      setCreatingSession(false);
    }
  };

  const handleSaveDailySession = async () => {
    if (!selectedModule || students.length === 0) return;
    setSaving(true);
    try {
      if (selectedSessionId) {
        const currentSess = sessions.find((s) => s.id === selectedSessionId);
        const dayKey = currentSess?.date || activeDate;
        const attendanceMap = {};
        students.forEach((s) => {
          const st =
            sessionEdits[selectedSessionId]?.[s.id] ??
            s.sessionHistory?.[selectedSessionId] ??
            dateAttendance[dayKey]?.[s.id];
          if (st) attendanceMap[s.id] = st;
        });
        const isUpdate = recordedSessionIds.has(selectedSessionId);
        const res = isUpdate
          ? await attendanceAPI.updateRegister({
              moduleId: selectedModule,
              sessionId: selectedSessionId,
              attendanceMap,
              note: dailyNote.trim(),
            })
          : await attendanceAPI.saveRegister({
              moduleId: selectedModule,
              sessionId: selectedSessionId,
              attendanceMap,
              note: dailyNote.trim(),
            });
        if (res?.success) {
          toast.success(res.message);
          setReportDate(dayKey);
          setJustSavedReport(true);
          setLastNotificationReport({
            alertsTriggered: Number(res.alertsTriggered || 0),
            summonsTriggered: Number(res.summonsTriggered || 0),
            notifiedStudents: Array.isArray(res.notifiedStudents) ? res.notifiedStudents : [],
          });
          await syncModuleRosterAndSessions(selectedModule, { silent: true, bustCache: true });
        }
      } else {
        const attendanceMap = dateAttendance[activeDate] || {};
        if (Object.keys(attendanceMap).length === 0) {
          toast.info("Tick at least one student for this date before saving.");
          setSaving(false);
          return;
        }
        const res = await attendanceAPI.saveMonthlyRegister({
          moduleId: selectedModule,
          records: [
            {
              date: activeDate,
              sessionName: `Roll Call (${activeDate})`,
              attendanceMap,
              note: dailyNote.trim(),
            },
          ],
        });
        if (res?.success) {
          toast.success(res.message);
          setReportDate(activeDate);
          setJustSavedReport(true);
          setLastNotificationReport({
            alertsTriggered: Number(res.alertsTriggered || 0),
            summonsTriggered: Number(res.summonsTriggered || 0),
            notifiedStudents: Array.isArray(res.notifiedStudents) ? res.notifiedStudents : [],
          });
          await syncModuleRosterAndSessions(selectedModule, { silent: true, bustCache: true });
        }
      }
    } catch (err) {
      toast.error("Failed to save daily attendance: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSession = async (sessionId) => {
    if (!sessionId) return;
    if (!window.confirm("Delete this attendance session and recalculate class attendance?")) return;
    setDeletingSessionId(sessionId);
    try {
      const res = await attendanceAPI.deleteSession(sessionId);
      if (res?.success) {
        toast.success(res.message || "Attendance session deleted.");
        await syncModuleRosterAndSessions(selectedModule, { silent: true, bustCache: true });
      }
    } catch (err) {
      toast.error("Failed to delete session: " + err.message);
    } finally {
      setDeletingSessionId(null);
    }
  };

  const handleExportMonthCsv = () => {
    if (!selectedModule || students.length === 0) {
      toast.info("No students loaded for export.");
      return;
    }
    const mod = modules.find((m) => m.id === selectedModule);
    const headers = [
      "Reg No",
      "Student Name",
      ...monthDays.map((d) => d.dateStr),
      "Present",
      "Absent",
      "Late",
      "Excused",
      `${monthMeta.short} Rate %`,
      "Overall Term %",
    ];
    const rows = filteredStudents.map((s) => {
      const ms = getStudentMonthStats(s.id);
      const ov = getOverallRate(s);
      return [
        s.regNo || s.id,
        s.name,
        ...monthDays.map((d) => {
          const st = dateAttendance[d.dateStr]?.[s.id];
          if (st === "present") return "P";
          if (st === "absent") return "A";
          if (st === "late") return "L";
          if (st === "excused") return "E";
          return "";
        }),
        ms.present,
        ms.absent,
        ms.late,
        ms.excused,
        ms.rate === null ? "-" : `${ms.rate}%`,
        ov === null ? "-" : `${ov}%`,
      ];
    });
    const csv = [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${mod?.code || "class"}-attendance-${monthPrefix}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${monthMeta.full} ${selectedYear} attendance sheet.`);
  };

  const handleSelectMonth = (monthNum) => {
    setSelectedMonth(monthNum);
    const nextDate = `${selectedYear}-${pad2(monthNum)}-01`;
    if (monthNum === today.getMonth() + 1 && selectedYear === today.getFullYear()) {
      setActiveDate(todayIso);
      setReportDate(todayIso);
    } else {
      setActiveDate(nextDate);
      setReportDate(nextDate);
    }
  };

  const visibleHistory = useMemo(() => {
    return historyLog.filter((rec) => {
      if (historyScope === "all") return true;
      const sess = sessions.find((s) => s.id === rec.sessionId);
      return (sess?.date || "").startsWith(monthPrefix);
    });
  }, [historyLog, historyScope, sessions, monthPrefix]);

  const activeDailyDate = useMemo(() => {
    if (selectedSessionId) {
      const sess = sessions.find((s) => s.id === selectedSessionId);
      if (sess?.date) return sess.date;
    }
    return activeDate;
  }, [selectedSessionId, sessions, activeDate]);

  const activeDailyCounts = useMemo(() => {
    const counts = { present: 0, absent: 0, late: 0, excused: 0, unmarked: 0 };
    students.forEach((s) => {
      const st = selectedSessionId
        ? sessionEdits[selectedSessionId]?.[s.id] ?? s.sessionHistory?.[selectedSessionId] ?? null
        : dateAttendance[activeDailyDate]?.[s.id] ?? null;
      if (st && Object.prototype.hasOwnProperty.call(counts, st)) counts[st] += 1;
      else counts.unmarked += 1;
    });
    return counts;
  }, [students, selectedSessionId, sessionEdits, dateAttendance, activeDailyDate]);

  const currentModuleObj = modules.find((m) => m.id === selectedModule);

  const dayReport = useMemo(() => {
    const dayMap = dateAttendance[reportDate] || {};
    const presentList = [];
    const absentList = [];
    const lateList = [];
    const excusedList = [];
    const unmarkedList = [];

    students.forEach((s) => {
      const st = dayMap[s.id] || null;
      if (st === "present") presentList.push(s);
      else if (st === "absent") absentList.push(s);
      else if (st === "late") lateList.push(s);
      else if (st === "excused") excusedList.push(s);
      else unmarkedList.push(s);
    });

    const recordedTotal = presentList.length + absentList.length + lateList.length + excusedList.length;
    const rate = calculateWeightedRate([
      ...presentList.map(() => "present"),
      ...absentList.map(() => "absent"),
      ...lateList.map(() => "late"),
      ...excusedList.map(() => "excused"),
    ]);

    return {
      total: students.length,
      recordedTotal,
      rate,
      presentList,
      absentList,
      lateList,
      excusedList,
      unmarkedList,
    };
  }, [students, dateAttendance, reportDate]);

  const weekDays = useMemo(
    () => getWeekDaysForDate(reportDate, includeWeekends),
    [reportDate, includeWeekends]
  );

  const weekSummary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let excused = 0;
    const allStatuses = [];
    weekDays.forEach((wd) => {
      const dayMap = dateAttendance[wd.dateStr] || {};
      students.forEach((s) => {
        const st = dayMap[s.id];
        if (!st) return;
        allStatuses.push(st);
        if (st === "present") present += 1;
        else if (st === "absent") absent += 1;
        else if (st === "late") late += 1;
        else if (st === "excused") excused += 1;
      });
    });
    return {
      start: weekDays[0]?.dateStr || reportDate,
      end: weekDays[weekDays.length - 1]?.dateStr || reportDate,
      present,
      absent,
      late,
      excused,
      rate: calculateWeightedRate(allStatuses),
    };
  }, [weekDays, dateAttendance, students, reportDate]);

  const printDayReportPdf = (targetDate = reportDate) => {
    if (students.length === 0) {
      toast.error("No students available to print daily attendance report.");
      return;
    }
    const dayMap = dateAttendance[targetDate] || {};
    const matchedSess = sessions.find((s) => s.date === targetDate);
    let p = 0;
    let a = 0;
    let l = 0;
    let ex = 0;
    let unm = 0;

    const rowsHtml = students
      .map((s, idx) => {
        const st = dayMap[s.id] || "";
        if (st === "present") p += 1;
        else if (st === "absent") a += 1;
        else if (st === "late") l += 1;
        else if (st === "excused") ex += 1;
        else unm += 1;

        const badgeColor =
          st === "present"
            ? "#047857;background:#d1fae5"
            : st === "absent"
              ? "#b91c1c;background:#fee2e2"
              : st === "late"
                ? "#b45309;background:#fef3c7"
                : st === "excused"
                  ? "#1d4ed8;background:#dbeafe"
                  : "#475569;background:#f1f5f9";
        const label = st ? st.toUpperCase() : "UNMARKED";
        return `
          <tr>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${idx + 1}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-family:monospace;">${escapeHtml(s.regNo || s.id)}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-weight:600;">${escapeHtml(s.name)}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:center;">
              <span style="padding:2px 8px;border-radius:999px;font-size:10px;font-weight:700;color:${badgeColor};">${label}</span>
            </td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(s.parentPhone || "—")}</td>
          </tr>`;
      })
      .join("");

    const recorded = p + a + l + ex;
    const dayPct = recorded > 0 ? Math.round(((p + ex + l * 0.75) / recorded) * 100) : 0;

    const html = `
      <!doctype html>
      <html>
        <head>
          <title>Daily Attendance Report — ${escapeHtml(currentModuleObj?.code || "Class")} (${escapeHtml(targetDate)})</title>
          <style>
            @page { size: A4 portrait; margin: 14mm; }
            body { font-family: Arial, sans-serif; color: #0f172a; margin: 0; }
          </style>
        </head>
        <body>
          <div style="border-bottom:2px solid #1e3a8a;padding-bottom:10px;margin-bottom:14px;">
            <h1 style="margin:0;color:#1e3a8a;font-size:19px;">G.S. NYAGATARE — Daily Attendance Report</h1>
            <p style="margin:4px 0 0 0;font-size:12px;color:#334155;">
              <strong>Class:</strong> ${escapeHtml(currentModuleObj?.code || "")} — ${escapeHtml(currentModuleObj?.name || "")} (${escapeHtml(currentModuleObj?.level || "")}) &bull;
              <strong>Date:</strong> ${escapeHtml(targetDate)} ${matchedSess?.name ? `(${escapeHtml(matchedSess.name)})` : ""} &bull;
              <strong>Teacher:</strong> ${escapeHtml(currentModuleObj?.teacherName || user?.name || "")}
            </p>
          </div>
          <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin-bottom:14px;">
            <div style="border:1px solid #cbd5e1;border-radius:6px;padding:8px;text-align:center;">
              <div style="font-size:10px;color:#64748b;font-weight:700;">TOTAL</div>
              <div style="font-size:18px;font-weight:800;">${students.length}</div>
            </div>
            <div style="border:1px solid #a7f3d0;background:#ecfdf5;border-radius:6px;padding:8px;text-align:center;">
              <div style="font-size:10px;color:#047857;font-weight:700;">PRESENT</div>
              <div style="font-size:18px;font-weight:800;color:#047857;">${p}</div>
            </div>
            <div style="border:1px solid #fecaca;background:#fef2f2;border-radius:6px;padding:8px;text-align:center;">
              <div style="font-size:10px;color:#b91c1c;font-weight:700;">ABSENT</div>
              <div style="font-size:18px;font-weight:800;color:#b91c1c;">${a}</div>
            </div>
            <div style="border:1px solid #fde68a;background:#fffbeb;border-radius:6px;padding:8px;text-align:center;">
              <div style="font-size:10px;color:#b45309;font-weight:700;">LATE</div>
              <div style="font-size:18px;font-weight:800;color:#b45309;">${l}</div>
            </div>
            <div style="border:1px solid #bfdbfe;background:#eff6ff;border-radius:6px;padding:8px;text-align:center;">
              <div style="font-size:10px;color:#1d4ed8;font-weight:700;">EXCUSED</div>
              <div style="font-size:18px;font-weight:800;color:#1d4ed8;">${ex}</div>
            </div>
            <div style="border:1px solid #cbd5e1;border-radius:6px;padding:8px;text-align:center;">
              <div style="font-size:10px;color:#475569;font-weight:700;">RATE${unm ? ` (${unm} UNM)` : ""}</div>
              <div style="font-size:18px;font-weight:800;color:#1e3a8a;">${recorded > 0 ? `${dayPct}%` : "—"}</div>
            </div>
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:11px;">
            <thead>
              <tr style="background:#f1f5f9;text-align:left;">
                <th style="padding:7px 8px;border-bottom:2px solid #cbd5e1;">#</th>
                <th style="padding:7px 8px;border-bottom:2px solid #cbd5e1;">Reg No</th>
                <th style="padding:7px 8px;border-bottom:2px solid #cbd5e1;">Student Name</th>
                <th style="padding:7px 8px;border-bottom:2px solid #cbd5e1;text-align:center;">Status</th>
                <th style="padding:7px 8px;border-bottom:2px solid #cbd5e1;">Parent Phone</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <div style="margin-top:26px;display:flex;justify-content:space-between;font-size:11px;color:#334155;">
            <div>Class Teacher Signature: _______________________</div>
            <div>Head Teacher Approval: _______________________</div>
          </div>
        </body>
      </html>`;
    openPrintHtml(html);
  };

  const printWeeklyReportPdf = (targetDate = reportDate) => {
    if (students.length === 0) {
      toast.error("No students available to print weekly attendance report.");
      return;
    }
    const wdList = getWeekDaysForDate(targetDate, includeWeekends);
    const dayTotals = wdList.map((wd) => {
      const map = dateAttendance[wd.dateStr] || {};
      let dp = 0;
      let da = 0;
      students.forEach((s) => {
        if (map[s.id] === "present") dp += 1;
        else if (map[s.id] === "absent") da += 1;
      });
      return { dp, da };
    });

    const rowsHtml = students
      .map((s, idx) => {
        let wp = 0;
        let wa = 0;
        let wl = 0;
        let wex = 0;
        const wkStatuses = [];
        const dayCells = wdList
          .map((wd) => {
            const st = dateAttendance[wd.dateStr]?.[s.id] || "";
            if (st) wkStatuses.push(st);
            if (st === "present") wp += 1;
            else if (st === "absent") wa += 1;
            else if (st === "late") wl += 1;
            else if (st === "excused") wex += 1;
            const sym =
              st === "present"
                ? "✓"
                : st === "absent"
                  ? "✕"
                  : st === "late"
                    ? "L"
                    : st === "excused"
                      ? "E"
                      : "—";
            const clr =
              st === "present"
                ? "#047857"
                : st === "absent"
                  ? "#b91c1c"
                  : st === "late"
                    ? "#b45309"
                    : st === "excused"
                      ? "#1d4ed8"
                      : "#94a3b8";
            return `<td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;text-align:center;font-weight:700;color:${clr};">${sym}</td>`;
          })
          .join("");
        const wkRate = calculateWeightedRate(wkStatuses);
        const ovRate = getOverallRate(s);
        return `
          <tr>
            <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;">${idx + 1}</td>
            <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;font-family:monospace;">${escapeHtml(s.regNo || s.id)}</td>
            <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;font-weight:600;">${escapeHtml(s.name)}</td>
            ${dayCells}
            <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;text-align:center;font-weight:700;color:#047857;">${wp}</td>
            <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;text-align:center;font-weight:700;color:#b91c1c;">${wa}</td>
            <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;text-align:center;">${wl}</td>
            <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;text-align:center;">${wex}</td>
            <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;text-align:center;font-weight:700;">${wkRate === null ? "—" : `${wkRate}%`}</td>
            <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;text-align:center;">${ovRate === null ? "—" : `${ovRate}%`}</td>
          </tr>`;
      })
      .join("");

    const dayHeadersHtml = wdList
      .map(
        (wd) =>
          `<th style="padding:6px;border-bottom:2px solid #cbd5e1;text-align:center;">${escapeHtml(wd.shortLabel)}</th>`
      )
      .join("");

    const footerCellsHtml = dayTotals
      .map(
        (dt) =>
          `<td style="padding:6px;border-top:2px solid #cbd5e1;text-align:center;font-size:10px;font-weight:700;">${dt.dp}P / ${dt.da}A</td>`
      )
      .join("");

    const html = `
      <!doctype html>
      <html>
        <head>
          <title>Weekly Attendance Report — ${escapeHtml(currentModuleObj?.code || "Class")} (${escapeHtml(wdList[0]?.dateStr)})</title>
          <style>
            @page { size: A4 landscape; margin: 12mm; }
            body { font-family: Arial, sans-serif; color: #0f172a; margin: 0; }
          </style>
        </head>
        <body>
          <div style="border-bottom:2px solid #1e3a8a;padding-bottom:8px;margin-bottom:12px;">
            <h1 style="margin:0;color:#1e3a8a;font-size:18px;">G.S. NYAGATARE — Weekly Attendance Register Report</h1>
            <p style="margin:4px 0 0 0;font-size:11px;color:#334155;">
              <strong>Class:</strong> ${escapeHtml(currentModuleObj?.code || "")} — ${escapeHtml(currentModuleObj?.name || "")} (${escapeHtml(currentModuleObj?.level || "")}) &bull;
              <strong>Week:</strong> ${escapeHtml(wdList[0]?.dateStr)} to ${escapeHtml(wdList[wdList.length - 1]?.dateStr)} &bull;
              <strong>Teacher:</strong> ${escapeHtml(currentModuleObj?.teacherName || user?.name || "")} &bull;
              <strong>Generated:</strong> ${escapeHtml(new Date().toLocaleString())}
            </p>
          </div>
          <p style="margin:0 0 10px 0;font-size:11px;color:#334155;">
            <strong>Weekly Totals:</strong> Present: ${weekSummary.present} &bull; Absent: ${weekSummary.absent} &bull; Late: ${weekSummary.late} &bull; Excused: ${weekSummary.excused} &bull;
            <strong>Weekly Rate:</strong> ${weekSummary.rate === null ? "No roll-call recorded" : `${weekSummary.rate}%`} &bull;
            Legend: ✓ = Present, ✕ = Absent, L = Late, E = Excused
          </p>
          <table style="width:100%;border-collapse:collapse;font-size:10.5px;">
            <thead>
              <tr style="background:#f1f5f9;text-align:left;">
                <th style="padding:6px;border-bottom:2px solid #cbd5e1;">#</th>
                <th style="padding:6px;border-bottom:2px solid #cbd5e1;">Reg No</th>
                <th style="padding:6px;border-bottom:2px solid #cbd5e1;">Student Name</th>
                ${dayHeadersHtml}
                <th style="padding:6px;border-bottom:2px solid #cbd5e1;text-align:center;color:#047857;">P</th>
                <th style="padding:6px;border-bottom:2px solid #cbd5e1;text-align:center;color:#b91c1c;">A</th>
                <th style="padding:6px;border-bottom:2px solid #cbd5e1;text-align:center;">L</th>
                <th style="padding:6px;border-bottom:2px solid #cbd5e1;text-align:center;">E</th>
                <th style="padding:6px;border-bottom:2px solid #cbd5e1;text-align:center;">Week %</th>
                <th style="padding:6px;border-bottom:2px solid #cbd5e1;text-align:center;">Term %</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
            <tfoot>
              <tr style="background:#f8fafc;">
                <td colspan="3" style="padding:6px;border-top:2px solid #cbd5e1;font-weight:700;">Daily Totals (Present / Absent)</td>
                ${footerCellsHtml}
                <td style="padding:6px;border-top:2px solid #cbd5e1;text-align:center;font-weight:700;color:#047857;">${weekSummary.present}</td>
                <td style="padding:6px;border-top:2px solid #cbd5e1;text-align:center;font-weight:700;color:#b91c1c;">${weekSummary.absent}</td>
                <td style="padding:6px;border-top:2px solid #cbd5e1;text-align:center;font-weight:700;">${weekSummary.late}</td>
                <td style="padding:6px;border-top:2px solid #cbd5e1;text-align:center;font-weight:700;">${weekSummary.excused}</td>
                <td colspan="2" style="padding:6px;border-top:2px solid #cbd5e1;text-align:center;font-weight:700;">${weekSummary.rate === null ? "—" : `${weekSummary.rate}%`}</td>
              </tr>
            </tfoot>
          </table>
          <div style="margin-top:22px;display:flex;justify-content:space-between;font-size:11px;color:#334155;">
            <div>Class Teacher Signature: _______________________</div>
            <div>Head Teacher Approval: _______________________</div>
          </div>
        </body>
      </html>`;
    openPrintHtml(html);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Monthly &amp; Daily Attendance Register
            </h1>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                socketConnected
                  ? "bg-emerald-500/15 text-emerald-700"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {socketConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {socketConnected ? "Live Sync" : "Offline"}
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Tick Present (✓), Absent (✕), Late (L), or Excused (E) across all 12 months. Saved absences alert parents automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5">
            <BookOpen className="h-4 w-4 text-primary shrink-0" />
            <select
              value={selectedModule}
              onChange={(e) => {
                setSelectedModule(e.target.value);
                setSelectedSessionId("");
                setDateAttendance({});
                setSessionEdits({});
                setDirtyDates(new Set());
              }}
              className="bg-transparent text-xs font-semibold text-foreground outline-none cursor-pointer"
            >
              {modules.length === 0 ? (
                <option value="">No classes available</option>
              ) : (
                modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} — {m.name} ({m.level})
                  </option>
                ))
              )}
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportMonthCsv}
            disabled={students.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> Export {monthMeta.short} CSV
          </button>

          <button
            type="button"
            onClick={() => printDayReportPdf(reportDate)}
            disabled={students.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer disabled:opacity-50"
            title="Print formatted Daily Attendance Report PDF"
          >
            <Printer className="h-3.5 w-3.5 text-primary" /> Day PDF
          </button>

          <button
            type="button"
            onClick={() => printWeeklyReportPdf(reportDate)}
            disabled={students.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer disabled:opacity-50"
            title="Print formatted Weekly Attendance Report PDF"
          >
            <FileText className="h-3.5 w-3.5 text-primary" /> Weekly PDF
          </button>

          <button
            type="button"
            onClick={() => syncModuleRosterAndSessions(selectedModule, { silent: true, bustCache: true })}
            disabled={refreshing || !selectedModule}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:block border-b pb-3 mb-3">
        <h2 className="text-lg font-bold">
          G.S. NYAGATARE — {currentModuleObj?.code} ({currentModuleObj?.name}) Attendance Sheet
        </h2>
        <p className="text-xs text-muted-foreground">
          Period: {monthMeta.full} {selectedYear} &bull; Teacher: {currentModuleObj?.teacherName || user?.name}
        </p>
      </div>

      {/* All 12 Months Selector + Year + View Mode Switch */}
      <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-primary" />
            <span className="text-xs font-bold text-foreground uppercase tracking-wider">Academic Calendar</span>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs font-bold text-foreground cursor-pointer"
            >
              {[today.getFullYear() - 1, today.getFullYear(), today.getFullYear() + 1].map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("monthly")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                viewMode === "monthly"
                  ? "bg-card text-primary shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" /> Monthly Sheet (All Days)
            </button>
            <button
              type="button"
              onClick={() => setViewMode("daily")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                viewMode === "daily"
                  ? "bg-card text-primary shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ListChecks className="h-3.5 w-3.5" /> Daily Session Roll-Call
            </button>
          </div>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
          {MONTHS.map((m) => {
            const active = selectedMonth === m.num;
            const recordedDays = recordedDaysByMonth[m.num] || 0;
            return (
              <button
                key={m.num}
                type="button"
                onClick={() => handleSelectMonth(m.num)}
                className={`flex flex-col items-center justify-center rounded-lg border px-2 py-1.5 text-xs transition-all cursor-pointer ${
                  active
                    ? "border-primary bg-primary text-primary-foreground shadow-xs"
                    : "border-border bg-background text-foreground hover:bg-muted/70"
                }`}
              >
                <span className="font-bold">{m.short}</span>
                <span
                  className={`text-[10px] ${
                    active ? "text-primary-foreground/85" : "text-muted-foreground"
                  }`}
                >
                  {recordedDays > 0 ? `${recordedDays}d saved` : "—"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Monthly KPI Strip */}
      {!loading && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
            <span className="text-xs font-semibold text-muted-foreground">
              {monthMeta.short} {selectedYear} Recorded Marks
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-emerald-600">{monthSummary.present}</span>
              <span className="text-xs text-muted-foreground font-semibold">Present</span>
              <span className="text-sm font-bold text-red-600 ml-2">{monthSummary.absent} Absent</span>
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
            <span className="text-xs font-semibold text-muted-foreground">
              {monthMeta.short} Avg Attendance
            </span>
            <div className="mt-1 text-2xl font-extrabold text-primary">
              {monthSummary.avgRate !== null ? `${monthSummary.avgRate}%` : "No roll-call yet"}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
            <span className="text-xs font-semibold text-muted-foreground">Late / Excused ({monthMeta.short})</span>
            <div className="mt-1 text-2xl font-extrabold text-amber-600">
              {monthSummary.late} Late &bull; {monthSummary.excused} Excused
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
            <span className="text-xs font-semibold text-muted-foreground">
              Alerts (&lt; {attendanceLimit}% or {repeatedAbsenceDays}+ abs)
            </span>
            <div className="mt-1 text-2xl font-extrabold text-red-600">{monthSummary.flagged} Learners</div>
          </div>
        </div>
      )}

      {loading ? (
        <AttendanceSkeleton />
      ) : viewMode === "monthly" ? (
        /* =================== MONTHLY CALENDAR MATRIX VIEW =================== */
        <div className="space-y-4">
          {/* Monthly Toolbar: Brush, Filters, Weekends toggle, Save */}
          <div className="rounded-xl border border-border bg-card p-4 shadow-xs space-y-3 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase text-muted-foreground mr-1">
                  Click Mode:
                </span>
                {BRUSH_MODES.map((bm) => (
                  <button
                    key={bm.key}
                    type="button"
                    onClick={() => setBrushMode(bm.key)}
                    className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[11px] font-bold transition-colors cursor-pointer ${
                      brushMode === bm.key
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {bm.key === "clear" && <Eraser className="h-3 w-3" />}
                    {bm.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeWeekends}
                    onChange={(e) => setIncludeWeekends(e.target.checked)}
                    className="rounded border-border accent-primary"
                  />
                  Include Weekends
                </label>

                <button
                  type="button"
                  onClick={() => handleMarkDayForDate(activeDate, "present")}
                  disabled={students.length === 0 || !activeDate.startsWith(monthPrefix)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/10 cursor-pointer disabled:opacity-50"
                  title="Mark all visible learners Present for Today / selected date"
                >
                  <CheckCheck className="h-3.5 w-3.5" /> Today All ✓
                </button>

                <button
                  type="button"
                  onClick={handleSaveMonthlyChanges}
                  disabled={saving || students.length === 0}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground hover:bg-primary/90 shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Save {monthMeta.short} Register{dirtyDates.size > 0 ? ` (${dirtyDates.size} day${dirtyDates.size > 1 ? "s" : ""})` : ""}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Filter student name or Reg No..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="h-8 w-56 rounded-lg border border-border bg-background pl-8 pr-3 text-xs"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold"
                >
                  <option value="all">All Learners ({students.length})</option>
                  <option value="at_risk">Below Threshold / Repeated Absences</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-emerald-500/15 text-emerald-700 font-bold">
                    ✓
                  </span>{" "}
                  Present
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-red-500/15 text-red-700 font-bold">
                    ✕
                  </span>{" "}
                  Absent
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-amber-500/15 text-amber-700 font-bold">
                    L
                  </span>{" "}
                  Late
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-blue-500/15 text-blue-700 font-bold">
                    E
                  </span>{" "}
                  Excused
                </span>
              </div>
            </div>
          </div>

          {/* Monthly Spreadsheet Grid */}
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-max w-full border-collapse text-xs">
                <thead className="bg-muted/40 border-b border-border">
                  <tr>
                    <th className="sticky left-0 z-20 bg-muted/95 backdrop-blur px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-muted-foreground border-r border-border min-w-[200px]">
                      Student ({filteredStudents.length})
                    </th>
                    {monthDays.map((d) => {
                      const isToday = d.dateStr === todayIso;
                      const isDirty = dirtyDates.has(d.dateStr);
                      const isSaved = savedDatesSet.has(d.dateStr);
                      return (
                        <th
                          key={d.dateStr}
                          className={`px-1 py-1.5 text-center border-r border-border/50 min-w-[36px] ${
                            isToday ? "bg-primary/10" : d.isWeekend ? "bg-muted/60" : ""
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenDayInDailyMode(d.dateStr)}
                            title={`Open ${d.dateStr} in Daily Roll-Call view`}
                            className="w-full flex flex-col items-center leading-tight hover:text-primary cursor-pointer"
                          >
                            <span className="text-[9px] font-semibold text-muted-foreground">{d.weekday}</span>
                            <span className={`text-[11px] font-extrabold ${isToday ? "text-primary" : "text-foreground"}`}>
                              {pad2(d.day)}
                            </span>
                            {(isDirty || isSaved) && (
                              <span
                                className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                                  isDirty ? "bg-amber-500" : "bg-emerald-500"
                                }`}
                              />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMarkDayForDate(d.dateStr, "present")}
                            title={`Mark all Present for ${d.dateStr}`}
                            className="mt-0.5 w-full rounded text-[9px] font-bold text-emerald-700 hover:bg-emerald-500/15 cursor-pointer print:hidden"
                          >
                            ✓
                          </button>
                        </th>
                      );
                    })}
                    <th className="px-2.5 py-2 text-center text-[10px] font-bold uppercase text-emerald-700 bg-muted/40 border-l border-border">
                      P
                    </th>
                    <th className="px-2.5 py-2 text-center text-[10px] font-bold uppercase text-red-600 bg-muted/40">
                      A
                    </th>
                    <th className="px-2.5 py-2 text-center text-[10px] font-bold uppercase text-foreground bg-muted/40">
                      {monthMeta.short} %
                    </th>
                    <th className="px-2.5 py-2 text-center text-[10px] font-bold uppercase text-foreground bg-muted/40">
                      Term %
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={monthDays.length + 5} className="py-10 text-center text-muted-foreground">
                        {modules.length === 0
                          ? "Create a class in My Classes and register students to begin taking attendance."
                          : "No students match your current filter."}
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((s, idx) => {
                      const ms = getStudentMonthStats(s.id);
                      const ov = getOverallRate(s);
                      const absTotal = getTotalAbsences(s);
                      const isFlagged = (ov !== null && ov < attendanceLimit) || absTotal >= repeatedAbsenceDays;
                      return (
                        <tr key={s.id} className="hover:bg-accent/15 transition-colors">
                          <td className="sticky left-0 z-10 bg-card px-3 py-2 border-r border-border">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-mono text-muted-foreground w-5 shrink-0">
                                {idx + 1}.
                              </span>
                              <div className="min-w-0">
                                <Link
                                  to={`/teacher/student-performance/${s.id}`}
                                  className="font-semibold text-foreground hover:text-primary hover:underline block truncate max-w-[165px]"
                                >
                                  {s.name}
                                </Link>
                                <span className="text-[10px] font-mono text-muted-foreground block truncate">
                                  {s.regNo || s.id}
                                </span>
                              </div>
                            </div>
                          </td>
                          {monthDays.map((d) => {
                            const st = dateAttendance[d.dateStr]?.[s.id] || null;
                            const cellClass =
                              st === "present"
                                ? "bg-emerald-500/15 text-emerald-700 border-emerald-500/40 font-extrabold"
                                : st === "absent"
                                  ? "bg-red-500/15 text-red-700 border-red-500/40 font-extrabold"
                                  : st === "late"
                                    ? "bg-amber-500/20 text-amber-800 border-amber-500/40 font-bold"
                                    : st === "excused"
                                      ? "bg-blue-500/15 text-blue-700 border-blue-500/40 font-bold"
                                      : "border-dashed border-border/70 text-muted-foreground/50 hover:border-primary/50 hover:text-primary";
                            const label =
                              st === "present"
                                ? "✓"
                                : st === "absent"
                                  ? "✕"
                                  : st === "late"
                                    ? "L"
                                    : st === "excused"
                                      ? "E"
                                      : "·";
                            return (
                              <td
                                key={d.dateStr}
                                className={`p-0.5 text-center border-r border-border/40 ${
                                  d.dateStr === todayIso ? "bg-primary/5" : ""
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => handleCellClick(s.id, d.dateStr)}
                                  title={`${s.name} (${d.dateStr}): ${st ? st.toUpperCase() : "Unmarked"} — click to tick`}
                                  className={`h-7 w-7 mx-auto inline-flex items-center justify-center rounded border text-xs transition-all cursor-pointer ${cellClass}`}
                                >
                                  {label}
                                </button>
                              </td>
                            );
                          })}
                          <td className="px-2.5 py-2 text-center font-bold text-emerald-700 border-l border-border">
                            {ms.present}
                          </td>
                          <td className="px-2.5 py-2 text-center font-bold text-red-600">{ms.absent}</td>
                          <td className="px-2.5 py-2 text-center font-bold text-foreground">
                            {ms.rate === null ? "-" : `${ms.rate}%`}
                          </td>
                          <td className="px-2.5 py-2 text-center">
                            {ov === null ? (
                              <span className="text-[11px] text-muted-foreground">-</span>
                            ) : isFlagged ? (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-red-500/10 px-2 py-0.5 text-[10px] font-bold text-red-600">
                                <AlertTriangle className="h-2.5 w-2.5" /> {ov}%
                              </span>
                            ) : (
                              <span className="font-bold text-emerald-700">{ov}%</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* =================== DAILY SESSION ROLL-CALL VIEW =================== */
        <div className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between rounded-xl border border-border bg-card p-4 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-muted-foreground">Date:</span>
                <input
                  type="date"
                  value={activeDailyDate}
                  onChange={(e) => {
                    const nextD = e.target.value;
                    setActiveDate(nextD);
                    setReportDate(nextD);
                    setJustSavedReport(false);
                    const matched = sessions.find((s) => s.date === nextD);
                    setSelectedSessionId(matched ? matched.id : "");
                  }}
                  className="h-8 rounded-md border border-border bg-background px-2.5 text-xs font-semibold"
                />
              </div>

              <select
                value={selectedSessionId}
                onChange={(e) => {
                  const sid = e.target.value;
                  setSelectedSessionId(sid);
                  const sess = sessions.find((s) => s.id === sid);
                  if (sess?.date) setActiveDate(sess.date);
                  const hist = historyLog.find((h) => h.sessionId === sid);
                  setDailyNote(hist?.note || "");
                }}
                className="h-8 rounded-md border border-border bg-background px-2.5 text-xs font-semibold text-foreground"
              >
                <option value="">Auto Roll Call ({activeDate})</option>
                {sessions.map((sess) => (
                  <option key={sess.id} value={sess.id}>
                    {sess.date} — {sess.name} {recordedSessionIds.has(sess.id) ? "✓" : "(New)"}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setShowAddSession(!showAddSession)}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-3 text-xs font-semibold hover:bg-muted cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Named Session
              </button>

              <button
                type="button"
                onClick={() => handleMarkDailyVisible(activeDailyDate, "present")}
                disabled={students.length === 0}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/10 cursor-pointer disabled:opacity-50"
              >
                <CheckCheck className="h-3.5 w-3.5" /> All Present ✓
              </button>

              <button
                type="button"
                onClick={() => handleMarkDailyVisible(activeDailyDate, "absent")}
                disabled={students.length === 0}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-3 text-xs font-semibold text-red-600 hover:bg-red-500/10 cursor-pointer disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" /> All Absent ✕
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search student or Reg No..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 w-48 rounded-md border border-border bg-background pl-8 pr-3 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={handleSaveDailySession}
                disabled={saving || students.length === 0}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-4 text-xs font-bold text-primary-foreground hover:bg-primary/90 cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save Daily Register
              </button>
            </div>
          </div>

          {/* Daily Counts & Optional Note */}
          <div className="rounded-xl border border-border bg-card p-3.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
              <span className="text-emerald-700">Present: {activeDailyCounts.present}</span>
              <span className="text-red-600">Absent: {activeDailyCounts.absent}</span>
              <span className="text-amber-700">Late: {activeDailyCounts.late}</span>
              <span className="text-blue-700">Excused: {activeDailyCounts.excused}</span>
              <span className="text-muted-foreground">Unmarked: {activeDailyCounts.unmarked}</span>
            </div>
            <input
              type="text"
              value={dailyNote}
              onChange={(e) => setDailyNote(e.target.value)}
              placeholder="Optional teacher note for this roll-call (e.g. Morning assembly check)..."
              className="h-8 sm:w-80 rounded-md border border-border bg-background px-3 text-xs"
            />
          </div>

          {showAddSession && (
            <form
              onSubmit={handleAddSessionSubmit}
              className="rounded-xl border border-border bg-card p-4 flex flex-wrap gap-3 items-end"
            >
              <div className="space-y-1 flex-1 min-w-[200px]">
                <label className="text-xs font-semibold text-muted-foreground">Session Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Morning Period 1 / Afternoon Lab"
                  value={newSessionName}
                  onChange={(e) => setNewSessionName(e.target.value)}
                  className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Date</label>
                <input
                  type="date"
                  value={newSessionDate}
                  onChange={(e) => setNewSessionDate(e.target.value)}
                  className="rounded-md border border-border bg-background px-3 py-1.5 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={creatingSession}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-emerald-600 px-4 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {creatingSession && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Create Session
              </button>
            </form>
          )}

          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-border text-xs">
                <thead className="bg-muted/30">
                  <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                    <th className="px-4 py-3 font-semibold">Student</th>
                    <th className="px-4 py-3 font-semibold">Tick Status ({activeDailyDate})</th>
                    <th className="px-4 py-3 text-center font-semibold">{monthMeta.short} %</th>
                    <th className="px-4 py-3 text-center font-semibold">Overall Flag</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-muted-foreground">
                        No students enrolled or matching filter.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((s) => {
                      const activeStatus = selectedSessionId
                        ? sessionEdits[selectedSessionId]?.[s.id] ?? s.sessionHistory?.[selectedSessionId] ?? null
                        : dateAttendance[activeDailyDate]?.[s.id] ?? null;
                      const ms = getStudentMonthStats(s.id);
                      const ov = getOverallRate(s);
                      const absCount = getTotalAbsences(s);
                      const flagged = (ov !== null && ov < attendanceLimit) || absCount >= repeatedAbsenceDays;
                      return (
                        <tr key={s.id} className="hover:bg-accent/20">
                          <td className="px-4 py-3">
                            <Link
                              to={`/teacher/student-performance/${s.id}`}
                              className="font-semibold text-foreground hover:text-primary hover:underline"
                            >
                              {s.name}
                            </Link>
                            <div className="text-[11px] text-muted-foreground font-mono">
                              {s.regNo || s.id}
                              {s.parentPhone ? ` • Parent: ${s.parentPhone}` : ""}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              {STATUS_OPTIONS.map((opt) => {
                                const selected = activeStatus === opt.key;
                                return (
                                  <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => {
                                      if (selectedSessionId) {
                                        setSessionEdits((prev) => ({
                                          ...prev,
                                          [selectedSessionId]: {
                                            ...(prev[selectedSessionId] || {}),
                                            [s.id]: opt.key,
                                          },
                                        }));
                                      }
                                      setDateAttendance((prev) => ({
                                        ...prev,
                                        [activeDailyDate]: {
                                          ...(prev[activeDailyDate] || {}),
                                          [s.id]: opt.key,
                                        },
                                      }));
                                      setDirtyDates((prev) => {
                                        const next = new Set(prev);
                                        next.add(activeDailyDate);
                                        return next;
                                      });
                                    }}
                                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-all ${
                                      selected
                                        ? opt.tone
                                        : "border-border bg-background text-muted-foreground hover:bg-muted"
                                    }`}
                                  >
                                    {opt.key === "present" && <Check className="h-3 w-3" />}
                                    {opt.key === "absent" && <X className="h-3 w-3" />}
                                    {opt.key === "late" && <Clock className="h-3 w-3" />}
                                    {opt.key === "excused" && <ShieldCheck className="h-3 w-3" />}
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center font-bold">
                            {ms.rate === null ? "-" : `${ms.rate}%`}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {ov === null ? (
                              <span className="text-muted-foreground">Unrecorded</span>
                            ) : flagged ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2.5 py-0.5 text-[10px] font-bold text-red-600">
                                <AlertTriangle className="h-3 w-3" /> {ov}% ({absCount} abs)
                              </span>
                            ) : (
                              <span className="text-emerald-600 font-semibold">{ov}% Regular</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Daily & Weekly Number Report Card (Live + Post-Save Summary) */}
      {!loading && students.length > 0 && (
        <div
          className={`rounded-xl border p-4 shadow-xs space-y-4 print:hidden transition-all ${
            justSavedReport ? "border-emerald-500/50 bg-emerald-500/5" : "border-border bg-card"
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border/70 pb-3">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-bold text-foreground">
                  Attendance Number Report ({reportDate})
                </h2>
                {justSavedReport && (
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                    Saved &amp; Updated
                  </span>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Exact count of Present, Absent, Late, Excused, and Unmarked learners for the selected day &amp; week ({weekSummary.start} to {weekSummary.end}).
              </p>
              <div className="text-[10px] text-muted-foreground block mt-0.5">
                Parent alerts trigger automatically via SMS &amp; Email on absence; 2+ absences in a week request a parent school visit.
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={reportDate}
                onChange={(e) => {
                  setReportDate(e.target.value);
                  setJustSavedReport(false);
                }}
                className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold"
              />
              <button
                type="button"
                onClick={() => printDayReportPdf(reportDate)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground hover:bg-primary/90 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" /> Print Day PDF
              </button>
              <button
                type="button"
                onClick={() => printWeeklyReportPdf(reportDate)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-bold text-foreground hover:bg-muted cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" /> Print Weekly PDF
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            <div className="rounded-lg border border-border bg-background p-3">
              <span className="text-[10px] font-bold uppercase text-muted-foreground block">Total Class</span>
              <span className="text-xl font-black text-foreground">{dayReport.total}</span>
            </div>
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3">
              <span className="text-[10px] font-bold uppercase text-emerald-700 block">Present</span>
              <span className="text-xl font-black text-emerald-700">{dayReport.presentList.length}</span>
            </div>
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3">
              <span className="text-[10px] font-bold uppercase text-red-700 block">Absent</span>
              <span className="text-xl font-black text-red-700">{dayReport.absentList.length}</span>
            </div>
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
              <span className="text-[10px] font-bold uppercase text-amber-700 block">Late</span>
              <span className="text-xl font-black text-amber-700">{dayReport.lateList.length}</span>
            </div>
            <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 p-3">
              <span className="text-[10px] font-bold uppercase text-blue-700 block">Excused</span>
              <span className="text-xl font-black text-blue-700">{dayReport.excusedList.length}</span>
            </div>
            <div className="rounded-lg border border-border bg-background p-3">
              <span className="text-[10px] font-bold uppercase text-muted-foreground block">
                Unmarked ({dayReport.rate !== null ? `${dayReport.rate}%` : "—"})
              </span>
              <span className="text-xl font-black text-foreground">{dayReport.unmarkedList.length}</span>
            </div>
          </div>

          {lastNotificationReport &&
            (lastNotificationReport.alertsTriggered > 0 ||
              lastNotificationReport.summonsTriggered > 0 ||
              lastNotificationReport.notifiedStudents.length > 0) && (
              <div className="rounded-lg border border-primary/25 bg-primary/5 p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-primary">
                    Automatic Parent Notifications Dispatched (SMS &amp; Email)
                  </span>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="rounded-full bg-background border border-border px-2.5 py-0.5 text-foreground">
                      Absence Alerts: {lastNotificationReport.alertsTriggered}
                    </span>
                    {lastNotificationReport.summonsTriggered > 0 && (
                      <span className="rounded-full bg-red-500/15 px-2.5 py-0.5 text-red-700">
                        School Visit Summons (2+ Absences/Wk): {lastNotificationReport.summonsTriggered}
                      </span>
                    )}
                  </div>
                </div>
                {lastNotificationReport.notifiedStudents.length > 0 && (
                  <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                    {lastNotificationReport.notifiedStudents.map((ns) => (
                      <div
                        key={ns.studentId}
                        className={`rounded-md border p-2 text-[11px] ${
                          ns.weeklySummons
                            ? "border-red-500/30 bg-red-500/10 text-red-900"
                            : "border-border bg-background text-foreground"
                        }`}
                      >
                        <div className="font-bold flex items-center justify-between gap-1">
                          <span className="truncate">{ns.studentName}</span>
                          {ns.weeklySummons && (
                            <span className="rounded bg-red-600 px-1.5 py-0.2 text-[9px] font-bold text-white shrink-0">
                              COME TO SCHOOL ({ns.weeklyAbsences}d/wk)
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-muted-foreground mt-0.5">
                          {ns.smsDispatched ? `SMS: ${ns.phones.join(", ")}` : "No parent phone"} &bull;{" "}
                          {ns.emailDispatched ? `Email: ${ns.emails.join(", ")}` : "No parent email"}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

          <div className="grid gap-3 md:grid-cols-3 text-xs">
            <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-3 space-y-1.5">
              <span className="font-bold text-red-700 block">
                Absent Students ({dayReport.absentList.length})
              </span>
              {dayReport.absentList.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">No absent students for {reportDate}.</p>
              ) : (
                <ul className="space-y-1 max-h-36 overflow-y-auto">
                  {dayReport.absentList.map((st) => (
                    <li key={st.id} className="flex items-center justify-between gap-2 text-[11px]">
                      <Link
                        to={`/teacher/student-performance/${st.id}`}
                        className="font-semibold text-foreground hover:text-primary hover:underline truncate"
                      >
                        {st.name}
                      </Link>
                      <span className="font-mono text-muted-foreground shrink-0">
                        {st.parentPhone || st.regNo || ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 space-y-1.5">
              <span className="font-bold text-amber-800 block">
                Late &amp; Excused ({dayReport.lateList.length + dayReport.excusedList.length})
              </span>
              {dayReport.lateList.length + dayReport.excusedList.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">None marked Late or Excused on {reportDate}.</p>
              ) : (
                <ul className="space-y-1 max-h-36 overflow-y-auto text-[11px]">
                  {dayReport.lateList.map((st) => (
                    <li key={`l-${st.id}`} className="flex items-center justify-between gap-2">
                      <Link to={`/teacher/student-performance/${st.id}`} className="font-semibold hover:underline truncate">
                        {st.name}
                      </Link>
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-bold text-amber-800">
                        Late
                      </span>
                    </li>
                  ))}
                  {dayReport.excusedList.map((st) => (
                    <li key={`e-${st.id}`} className="flex items-center justify-between gap-2">
                      <Link to={`/teacher/student-performance/${st.id}`} className="font-semibold hover:underline truncate">
                        {st.name}
                      </Link>
                      <span className="rounded bg-blue-500/20 px-1.5 py-0.2 text-[10px] font-bold text-blue-800">
                        Excused
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-700">
                  Present Students ({dayReport.presentList.length})
                </span>
                {dayReport.presentList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowPresentNames((v) => !v)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-bold text-primary hover:underline cursor-pointer"
                  >
                    {showPresentNames ? "Hide List" : "View Names"}
                    {showPresentNames ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                  </button>
                )}
              </div>
              {dayReport.presentList.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">No Present ticks yet on {reportDate}.</p>
              ) : showPresentNames ? (
                <ul className="space-y-1 max-h-36 overflow-y-auto text-[11px]">
                  {dayReport.presentList.map((st, idx) => (
                    <li key={st.id} className="truncate">
                      <span className="font-mono text-muted-foreground mr-1">{idx + 1}.</span>
                      <Link to={`/teacher/student-performance/${st.id}`} className="font-semibold hover:underline">
                        {st.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  {dayReport.presentList.length} of {dayReport.total} learner(s) ticked Present. Weekly summary ({weekSummary.start} to {weekSummary.end}): {weekSummary.present}P / {weekSummary.absent}A.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Attendance Audit Trail */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold text-foreground">
              Saved Roll-Call Sessions &amp; Audit History
            </h2>
          </div>
          <div className="inline-flex rounded-lg border border-border bg-muted/30 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setHistoryScope("month")}
              className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                historyScope === "month" ? "bg-card text-primary shadow-xs" : "text-muted-foreground"
              }`}
            >
              {monthMeta.short} {selectedYear}
            </button>
            <button
              type="button"
              onClick={() => setHistoryScope("all")}
              className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                historyScope === "all" ? "bg-card text-primary shadow-xs" : "text-muted-foreground"
              }`}
            >
              All Months ({historyLog.length})
            </button>
          </div>
        </div>

        {visibleHistory.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {historyScope === "month"
              ? `No saved roll-call registers in ${monthMeta.full} ${selectedYear} yet.`
              : "No saved attendance registers yet for this class."}
          </p>
        ) : (
          <div className="divide-y divide-border/60 text-xs">
            {visibleHistory.map((rec) => {
              const sess = sessions.find((x) => x.id === rec.sessionId);
              const statuses = Object.values(rec.attendanceMap || {});
              const presentCnt = statuses.filter((x) => x === "present").length;
              const absentCnt = statuses.filter((x) => x === "absent").length;
              const lateCnt = statuses.filter((x) => x === "late").length;
              const excusedCnt = statuses.filter((x) => x === "excused").length;
              return (
                <div key={rec.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <span className="font-bold text-foreground">{sess?.name || rec.sessionId}</span>{" "}
                    ({sess?.date || ""}) &mdash;{" "}
                    <span className="text-muted-foreground">Updated by {rec.updatedBy || "Teacher"}</span>
                    {rec.note && (
                      <span className="block text-[11px] text-muted-foreground italic mt-0.5">
                        Note: {rec.note}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      Present: {presentCnt} &bull; Absent: {absentCnt} &bull; Late: {lateCnt} &bull; Excused:{" "}
                      {excusedCnt}
                    </span>
                    {sess?.date && (
                      <button
                        type="button"
                        onClick={() => handleOpenDayInDailyMode(sess.date)}
                        className="rounded border border-border px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/10 cursor-pointer"
                      >
                        Edit Day
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={deletingSessionId === rec.sessionId}
                      onClick={() => handleDeleteSession(rec.sessionId)}
                      className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 text-[11px] font-semibold text-red-600 hover:bg-red-500/10 cursor-pointer disabled:opacity-50"
                      title="Delete session and recalculate rates"
                    >
                      {deletingSessionId === rec.sessionId ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Trash2 className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
