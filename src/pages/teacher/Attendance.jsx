import { useState, useEffect } from "react";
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
} from "lucide-react";
import { useModuleStore } from "@/stores/moduleStore";
import { studentAPI, attendanceAPI } from "@/lib/api";
import { toast } from "sonner";

const STATUS_OPTIONS = [
  { key: "present", label: "Present", tone: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30" },
  { key: "absent", label: "Absent", tone: "bg-red-500/15 text-red-600 border-red-500/30" },
  { key: "late", label: "Late", tone: "bg-amber-500/15 text-amber-600 border-amber-500/30" },
  { key: "excused", label: "Excused", tone: "bg-blue-500/15 text-blue-600 border-blue-500/30" },
];

export default function Attendance() {
  const { modules, fetchModules } = useModuleStore();

  useEffect(() => {
    fetchModules();
  }, [fetchModules]);

  const [selectedModule, setSelectedModule] = useState("");
  const [students, setStudents] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [historyLog, setHistoryLog] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [showAddSession, setShowAddSession] = useState(false);
  const [newSessionName, setNewSessionName] = useState("");
  const [newSessionDate, setNewSessionDate] = useState(() => new Date().toISOString().split("T")[0]);

  useEffect(() => {
    if (modules.length > 0 && !selectedModule) {
      setSelectedModule(modules[0].id);
    }
  }, [modules, selectedModule]);

  const syncModuleRosterAndSessions = async (modId) => {
    if (!modId) return;
    setLoading(true);
    try {
      const [sessionRes, res, regRes] = await Promise.all([
        attendanceAPI.getSessions(modId),
        studentAPI.getAll({ moduleId: modId }),
        attendanceAPI.getRegister(modId),
      ]);

      const activeSessionsList = sessionRes?.sessions || [];
      setSessions(activeSessionsList);
      const registerMap = regRes?.register || {};
      setHistoryLog(Array.isArray(regRes?.history) ? regRes.history : []);

      if (res?.success && res?.students) {
        setStudents(
          res.students.map((s) => {
            const existing = registerMap[s.id] || {};
            const history = { ...existing };
            activeSessionsList.forEach((sess) => {
              if (!history[sess.id]) {
                history[sess.id] = parseFloat(s.attendance) >= 80 ? "present" : "absent";
              }
            });
            return {
              id: s.id,
              name: s.name,
              email: s.email,
              dbAttendance: s.attendance,
              missedDays: s.missedDays || 0,
              attendanceHistory: history,
            };
          })
        );
        if (activeSessionsList.length > 0 && !selectedSessionId) {
          setSelectedSessionId(activeSessionsList[activeSessionsList.length - 1].id);
        }
      }
    } catch (err) {
      toast.error("Failed to load attendance register: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedModule) {
      syncModuleRosterAndSessions(selectedModule);
    }
  }, [selectedModule]);

  const getAttendanceRate = (student) => {
    const history = student.attendanceHistory || {};
    if (sessions.length === 0) return student.dbAttendance ?? 100;
    let weighted = 0;
    sessions.forEach((s) => {
      const st = history[s.id];
      if (st === "present" || st === "excused") weighted += 1;
      else if (st === "late") weighted += 0.75;
    });
    return Math.round((weighted / sessions.length) * 100);
  };

  const countAbsences = (student) => {
    const history = student.attendanceHistory || {};
    return sessions.filter((s) => history[s.id] === "absent").length;
  };

  const handleAddSessionSubmit = async (e) => {
    e.preventDefault();
    if (!newSessionName.trim()) {
      toast.error("Please provide a session title.");
      return;
    }
    try {
      const res = await attendanceAPI.createSession({
        moduleId: selectedModule,
        name: newSessionName,
        date: newSessionDate,
      });
      if (res?.success) {
        const newSessionObj = res.session;
        setSessions((prev) => [...prev, newSessionObj]);
        setStudents((prev) =>
          prev.map((s) => ({
            ...s,
            attendanceHistory: { ...s.attendanceHistory, [newSessionObj.id]: "present" },
          }))
        );
        setSelectedSessionId(newSessionObj.id);
        setNewSessionName("");
        setShowAddSession(false);
        toast.success(`Created attendance session "${newSessionName}".`);
      }
    } catch (err) {
      toast.error("Failed to create session: " + err.message);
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

  const isExistingRecord = historyLog.some(
    (h) => h.moduleId === selectedModule && h.sessionId === selectedSessionId
  );

  const handleSaveRegister = async () => {
    if (!selectedSessionId) {
      toast.error("Select or create an attendance session first.");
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
        syncModuleRosterAndSessions(selectedModule);
      }
    } catch (err) {
      toast.error("Failed to save attendance: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const filteredStudents = students.filter(
    (s) =>
      s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Daily Attendance & History</h1>
          <p className="text-sm text-muted-foreground">
            Mark students as Present, Absent, Late, or Excused for assigned classes, update authorized records, and inspect attendance history.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-primary" />
          <select
            value={selectedModule}
            onChange={(e) => {
              setSelectedModule(e.target.value);
              setSelectedSessionId("");
            }}
            className="rounded-md border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground"
          >
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.code} — {m.name} ({m.level})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Session Picker + Create Session + Save/Update Button */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-border bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="h-4 w-4 text-primary" />
          <select
            value={selectedSessionId}
            onChange={(e) => setSelectedSessionId(e.target.value)}
            className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground"
          >
            {sessions.map((sess) => (
              <option key={sess.id} value={sess.id}>
                {sess.date} — {sess.name}
              </option>
            ))}
          </select>
          <button
            onClick={() => setShowAddSession(!showAddSession)}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-3 text-xs font-semibold hover:bg-muted cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> New Session
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              type="text"
              placeholder="Filter student..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="rounded-md border border-border bg-background py-1.5 pl-8 pr-3 text-xs"
            />
          </div>
          <button
            onClick={handleSaveRegister}
            disabled={saving || !selectedSessionId}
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
          <button type="submit" className="h-8 rounded-md bg-emerald-600 px-4 text-xs font-semibold text-white cursor-pointer">
            Create Session
          </button>
        </form>
      )}

      {/* Register Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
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
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-muted-foreground">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
                  </td>
                </tr>
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-muted-foreground">
                    No students enrolled in this assigned subject.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((s) => {
                  const activeStatus = s.attendanceHistory?.[selectedSessionId] || "present";
                  const rate = getAttendanceRate(s);
                  const absCount = Math.max(s.missedDays || 0, countAbsences(s));
                  return (
                    <tr key={s.id} className="hover:bg-accent/20">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">{s.name}</div>
                        <div className="text-[11px] text-muted-foreground">{s.email}</div>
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
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center font-bold">{rate}%</td>
                      <td className="px-4 py-3 text-center">
                        {rate < 80 || absCount >= 3 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2.5 py-0.5 text-[10px] font-bold text-red-600">
                            <AlertTriangle className="h-3 w-3" /> Repeated Absences ({absCount})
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
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <History className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-bold text-foreground">Attendance Update & Session History</h2>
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
                    <span className="font-bold text-foreground">{sess?.name || rec.sessionId}</span> ({sess?.date || ""}) —{" "}
                    <span className="text-muted-foreground">Updated by {rec.updatedBy || "Teacher"}</span>
                  </div>
                  <div className="text-[11px] font-semibold text-muted-foreground">
                    Present: {presentCnt} • Absent: {absentCnt} • Late: {lateCnt} • Excused: {excusedCnt}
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
