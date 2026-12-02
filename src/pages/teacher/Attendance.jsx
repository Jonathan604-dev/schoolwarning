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
} from "lucide-react";
import { useModuleStore } from "@/stores/moduleStore";
import { useAuthStore } from "@/stores/authStore";
import { studentAPI, attendanceAPI, settingsAPI } from "@/lib/api";
import { socket } from "@/lib/socket";
import { toast } from "sonner";

const STATUS_OPTIONS = [
  { key: "present", label: "Present", tone: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30" },
  { key: "absent", label: "Absent", tone: "bg-red-500/15 text-red-600 border-red-500/30" },
  { key: "late", label: "Late", tone: "bg-amber-500/15 text-amber-600 border-amber-500/30" },
  { key: "excused", label: "Excused", tone: "bg-blue-500/15 text-blue-600 border-blue-500/30" },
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

function AttendanceSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-label="Loading attendance register">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-20 rounded-xl border border-border bg-card p-4 space-y-2">
            <div className="h-3 w-20 rounded bg-muted" />
            <div className="h-6 w-12 rounded bg-muted" />
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        {[1, 2, 3, 4].map((r) => (
          <div key={r} className="h-12 rounded-lg bg-muted/50" />
        ))}
      </div>
    </div>
  );
}

export default function Attendance() {
  const [searchParams] = useSearchParams();
  const { modules, fetchModules } = useModuleStore();
  const user = useAuthStore((s) => s.user);

  const [selectedModule, setSelectedModule] = useState("");
  const [students, setStudents] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [historyLog, setHistoryLog] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [attendanceLimit, setAttendanceLimit] = useState(80);
  const [repeatedAbsenceDays, setRepeatedAbsenceDays] = useState(3);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [creatingSession, setCreatingSession] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [showAddSession, setShowAddSession] = useState(false);
  const [newSessionName, setNewSessionName] = useState("");
  const [newSessionDate, setNewSessionDate] = useState(() => new Date().toISOString().split("T")[0]);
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

  const applyAttendancePayload = useCallback(
    ({ activeSessionsList, studentRows, registerMap, history }) => {
      setSessions(activeSessionsList);
      setHistoryLog(history);
      setStudents(
        studentRows.map((s) => ({
          id: s.id,
          name: s.name,
          regNo: s.regNo,
          email: s.email,
          dbAttendance: s.attendance,
          missedDays: Number(s.missedDays || 0),
          attendanceHistory: { ...(registerMap[s.id] || {}) },
        }))
      );
      setSelectedSessionId((prev) => {
        if (prev && activeSessionsList.some((x) => x.id === prev)) return prev;
        return activeSessionsList.length > 0 ? activeSessionsList[activeSessionsList.length - 1].id : "";
      });
    },
    []
  );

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

  const recordedSessionIds = useMemo(
    () => new Set(historyLog.filter((h) => h.moduleId === selectedModule).map((h) => h.sessionId)),
    [historyLog, selectedModule]
  );

  const getAttendanceRate = (student) => {
    const history = student.attendanceHistory || {};
    const markedSessions = sessions.filter(
      (s) => recordedSessionIds.has(s.id) && history[s.id]
    );
    if (markedSessions.length === 0) {
      return student.dbAttendance ?? 0;
    }
    let weighted = 0;
    markedSessions.forEach((s) => {
      const st = history[s.id];
      if (st === "present" || st === "excused") weighted += 1;
      else if (st === "late") weighted += 0.75;
    });
    return Math.round((weighted / markedSessions.length) * 100);
  };

  const countAbsences = (student) => {
    const history = student.attendanceHistory || {};
    return sessions.filter((s) => history[s.id] === "absent").length;
  };

  const handleAddSessionSubmit = async (e) => {
    e.preventDefault();
    if (!selectedModule) {
      toast.error("Please select a class first.");
      return;
    }
    if (!newSessionName.trim()) {
      toast.error("Please provide a session title.");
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
        const newSessionObj = res.session;
        setSessions((prev) => [...prev, newSessionObj]);
        setSelectedSessionId(newSessionObj.id);
        setNewSessionName("");
        setShowAddSession(false);
        toast.success(`Created attendance session "${newSessionObj.name}".`);
      }
    } catch (err) {
      toast.error("Failed to create session: " + err.message);
    } finally {
      setCreatingSession(false);
    }
  };

  const handleStatusChange = (studentId, status) => {
    if (!selectedSessionId) return;
    setStudents((prev) =>
      prev.map((s) =>
        s.id === studentId
          ? { ...s, attendanceHistory: { ...s.attendanceHistory, [selectedSessionId]: status } }
          : s
      )
    );
  };

  const handleMarkAllPresent = () => {
    if (!selectedSessionId || students.length === 0) return;
    setStudents((prev) =>
      prev.map((s) => ({
        ...s,
        attendanceHistory: { ...s.attendanceHistory, [selectedSessionId]: "present" },
      }))
    );
    toast.info(`Marked all ${students.length} students Present for this session (remember to Save).`);
  };

  const isExistingRecord = historyLog.some(
    (h) => h.moduleId === selectedModule && h.sessionId === selectedSessionId
  );

  const handleSaveRegister = async () => {
    if (!selectedSessionId) {
      toast.error("Select or create an attendance session first.");
      return;
    }
    if (students.length === 0) {
      toast.error("No students enrolled in this class to record.");
      return;
    }
    setSaving(true);
    try {
      const attendanceMap = {};
      students.forEach((s) => {
        attendanceMap[s.id] = s.attendanceHistory?.[selectedSessionId] || "present";
      });
      const payload = { moduleId: selectedModule, sessionId: selectedSessionId, attendanceMap };
      const res = isExistingRecord
        ? await attendanceAPI.updateRegister(payload)
        : await attendanceAPI.saveRegister(payload);
      if (res?.success) {
        toast.success(res.message);
        await syncModuleRosterAndSessions(selectedModule, { silent: true, bustCache: true });
      }
    } catch (err) {
      toast.error("Failed to save attendance: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const filteredStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        (s.name || "").toLowerCase().includes(q) ||
        (s.email || "").toLowerCase().includes(q) ||
        (s.regNo || "").toLowerCase().includes(q)
    );
  }, [students, searchTerm]);

  const activeSessionCounts = useMemo(() => {
    const counts = { present: 0, absent: 0, late: 0, excused: 0 };
    if (!selectedSessionId) return counts;
    students.forEach((s) => {
      const st = s.attendanceHistory?.[selectedSessionId];
      if (st && Object.prototype.hasOwnProperty.call(counts, st)) {
        counts[st] += 1;
      }
    });
    return counts;
  }, [students, selectedSessionId]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Daily Attendance &amp; History</h1>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                socketConnected
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {socketConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {socketConnected ? "Live Sync" : "Offline"}
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Mark Present, Absent, Late, or Excused per session. Absences automatically notify both Father &amp; Mother via SMS and Email.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => syncModuleRosterAndSessions(selectedModule, { silent: true, bustCache: true })}
            disabled={refreshing || !selectedModule}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-accent cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh
          </button>

          <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5">
            <BookOpen className="h-4 w-4 text-primary shrink-0" />
            <select
              value={selectedModule}
              onChange={(e) => {
                setSelectedModule(e.target.value);
                setSelectedSessionId("");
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
        </div>
      </div>

      {/* Live Session KPI Strip */}
      {!loading && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
            <span className="text-xs font-semibold text-muted-foreground">Marked Present</span>
            <div className="mt-1 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {activeSessionCounts.present}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
            <span className="text-xs font-semibold text-muted-foreground">Marked Absent (Parent Alert)</span>
            <div className="mt-1 text-2xl font-extrabold text-red-600 dark:text-red-400">
              {activeSessionCounts.absent}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
            <span className="text-xs font-semibold text-muted-foreground">Late / Excused</span>
            <div className="mt-1 text-2xl font-extrabold text-amber-600 dark:text-amber-400">
              {activeSessionCounts.late + activeSessionCounts.excused}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
            <span className="text-xs font-semibold text-muted-foreground">School Alert Threshold</span>
            <div className="mt-1 text-2xl font-extrabold text-primary">
              &lt; {attendanceLimit}%
            </div>
          </div>
        </div>
      )}

      {/* Session Picker + Create Session + Actions */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between rounded-xl border border-border bg-card p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="h-4 w-4 text-primary" />
          <select
            value={selectedSessionId}
            onChange={(e) => setSelectedSessionId(e.target.value)}
            className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground"
          >
            {sessions.length === 0 ? (
              <option value="">No sessions created yet</option>
            ) : (
              sessions.map((sess) => (
                <option key={sess.id} value={sess.id}>
                  {sess.date} — {sess.name} {recordedSessionIds.has(sess.id) ? "✓" : "(Unsaved)"}
                </option>
              ))
            )}
          </select>
          <button
            type="button"
            onClick={() => setShowAddSession(!showAddSession)}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-3 text-xs font-semibold hover:bg-muted cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> New Session
          </button>
          <button
            type="button"
            onClick={handleMarkAllPresent}
            disabled={!selectedSessionId || students.length === 0}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-3 text-xs font-semibold text-secondary hover:bg-secondary/10 cursor-pointer disabled:opacity-50"
          >
            <CheckCheck className="h-3.5 w-3.5" /> Mark All Present
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search name, Reg No, email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full sm:w-52 rounded-md border border-border bg-background py-1.5 pl-8 pr-3 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={handleSaveRegister}
            disabled={saving || !selectedSessionId || students.length === 0}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            {isExistingRecord ? "Update Authorized Record" : "Save Daily Register"}
          </button>
        </div>
      </div>

      {showAddSession && (
        <form onSubmit={handleAddSessionSubmit} className="rounded-xl border border-border bg-card p-4 flex flex-wrap gap-3 items-end">
          <div className="space-y-1 flex-1 min-w-[200px]">
            <label className="text-xs font-semibold text-muted-foreground">Session Title</label>
            <input
              type="text"
              required
              placeholder="e.g. Week 2 Morning Class"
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
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#059669] px-4 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            {creatingSession && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Create Session
          </button>
        </form>
      )}

      {loading ? (
        <AttendanceSkeleton />
      ) : (
        <>
          {/* Register Table */}
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-border text-xs">
                <thead className="bg-muted/30">
                  <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                    <th className="px-4 py-3 font-semibold">Student</th>
                    <th className="px-4 py-3 font-semibold">Attendance Status (Present / Absent / Late / Excused)</th>
                    <th className="px-4 py-3 text-center font-semibold">Term Attendance %</th>
                    <th className="px-4 py-3 text-center font-semibold">Absences Flag</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-muted-foreground">
                        {modules.length === 0
                          ? "Create a class in My Classes and register students to start taking attendance."
                          : "No students enrolled in this class yet."}
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((s) => {
                      const activeStatus = s.attendanceHistory?.[selectedSessionId] || null;
                      const rate = getAttendanceRate(s);
                      const absCount = Math.max(s.missedDays || 0, countAbsences(s));
                      return (
                        <tr key={s.id} className="hover:bg-accent/20">
                          <td className="px-4 py-3">
                            <Link to={`/teacher/student-performance/${s.id}`} className="font-semibold text-foreground hover:text-primary hover:underline">
                              {s.name}
                            </Link>
                            <div className="text-[11px] text-muted-foreground">
                              {s.regNo ? <span className="font-mono mr-2">{s.regNo}</span> : null}
                              {s.email}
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
                                    onClick={() => handleStatusChange(s.id, opt.key)}
                                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-all ${
                                      selected ? opt.tone : "border-border bg-background text-muted-foreground hover:bg-muted"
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
                              {!activeStatus && (
                                <span className="self-center text-[10px] font-semibold text-muted-foreground ml-1">
                                  (Unmarked)
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center font-bold">{rate}%</td>
                          <td className="px-4 py-3 text-center">
                            {rate < attendanceLimit || absCount >= repeatedAbsenceDays ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2.5 py-0.5 text-[10px] font-bold text-red-600">
                                <AlertTriangle className="h-3 w-3" /> Alert ({absCount} absences)
                              </span>
                            ) : (
                              <span className="text-emerald-600 font-semibold">Regular</span>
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

          {/* Attendance History Audit Trail */}
          <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <History className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold text-foreground">Attendance Update &amp; Session History</h2>
            </div>
            {historyLog.length === 0 ? (
              <p className="text-xs text-muted-foreground">No saved attendance registers yet for this subject.</p>
            ) : (
              <div className="divide-y divide-border/60 text-xs">
                {historyLog.map((rec) => {
                  const sess = sessions.find((x) => x.id === rec.sessionId);
                  const statuses = Object.values(rec.attendanceMap || {});
                  const presentCnt = statuses.filter((x) => x === "present").length;
                  const absentCnt = statuses.filter((x) => x === "absent").length;
                  const lateCnt = statuses.filter((x) => x === "late").length;
                  const excusedCnt = statuses.filter((x) => x === "excused").length;
                  return (
                    <div key={rec.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div>
                        <span className="font-bold text-foreground">{sess?.name || rec.sessionId}</span> ({sess?.date || ""}) &mdash;{" "}
                        <span className="text-muted-foreground">Updated by {rec.updatedBy || "Teacher"}</span>
                      </div>
                      <div className="text-[11px] font-semibold text-muted-foreground">
                        Present: {presentCnt} &bull; Absent: {absentCnt} &bull; Late: {lateCnt} &bull; Excused: {excusedCnt}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
