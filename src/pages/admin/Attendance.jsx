import { useState, useEffect } from "react";
import { Calendar, Users, AlertTriangle, Send, RefreshCw, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { studentAPI, settingsAPI } from "@/lib/api";

export default function Attendance() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(null);
  const [attendanceLimit, setAttendanceLimit] = useState(80);

  const fetchAttendanceData = async () => {
    try {
      setLoading(true);
      const [res, cfgRes] = await Promise.all([
        studentAPI.getAll(),
        settingsAPI.get().catch(() => ({ success: false })),
      ]);
      if (res?.success) {
        setStudents(res.students || []);
      }
      if (cfgRes?.success && cfgRes.settings?.attendanceLimit) {
        setAttendanceLimit(Number(cfgRes.settings.attendanceLimit));
      }
    } catch (err) {
      toast.error("Failed to load school attendance records: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAttendanceData();
    const handleSocketChange = () => fetchAttendanceData();
    window.addEventListener("GSN_db_change", handleSocketChange);
    return () => window.removeEventListener("GSN_db_change", handleSocketChange);
  }, []);

  const warnings = students
    .filter((s) => parseFloat(s.attendance) < attendanceLimit)
    .map((s) => {
      const diff = 100 - parseFloat(s.attendance);
      const consecutiveMissed = s.missedDays || Math.max(1, Math.round(diff / 6));
      return {
        id: s.id,
        studentName: s.name,
        level: s.level || "Senior 1",
        attendanceRate: parseFloat(s.attendance),
        consecutiveMissed,
        course: s.course_name || s.department || "Core Classes",
        parentPhone: s.parentPhone || s.parentName || "Linked Parent",
      };
    });

  const avgAttendance = students.length > 0
    ? (students.reduce((acc, s) => acc + parseFloat(s.attendance), 0) / students.length).toFixed(1)
    : "0.0";

  const monitoredClasses = new Set(students.map((s) => s.level || s.department).filter(Boolean)).size;

  const dispatchWarning = async (w) => {
    const note = `Repeated absence notice: attendance dropped to ${w.attendanceRate}% (threshold ${attendanceLimit}%). Parent SMS follow-up initiated.`;
    setIsSubmitting(w.id);
    try {
      const res = await studentAPI.intervene(w.id, "Repeated Absence Parent SMS", note);
      if (res?.success) {
        toast.success(`Parent SMS warning logged for ${w.studentName}!`);
      }
    } catch (err) {
      toast.error("Failed to log warning: " + err.message);
    } finally {
      setIsSubmitting(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">School-Wide Attendance Monitor</h1>
          <p className="text-sm text-muted-foreground">
            Monitor daily student attendance across all classes and identify learners with repeated absences below {attendanceLimit}%.
          </p>
        </div>
        <button
          onClick={fetchAttendanceData}
          disabled={loading}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-semibold hover:bg-accent cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[color:var(--uk-blue)]/10 text-[color:var(--uk-blue)]">
            <Calendar className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">School Avg Attendance</div>
            <div className="text-lg font-bold text-foreground">{avgAttendance}%</div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[color:var(--risk-high)]/10 text-[color:var(--risk-high)]">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Repeated Absence Warnings</div>
            <div className="text-lg font-bold text-foreground">{warnings.length} Under {attendanceLimit}%</div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[color:var(--risk-low)]/10 text-[color:var(--risk-low)]">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Monitored Classes</div>
            <div className="text-lg font-bold text-foreground">{monitoredClasses} Classes</div>
          </div>
        </div>
      </div>

      {/* Warnings Table */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <AlertTriangle className="h-5 w-5 text-[color:var(--risk-high)]" />
          <h2 className="text-base font-bold text-foreground">Students with Repeated Absences</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border text-xs">
            <thead className="bg-muted/30">
              <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                <th className="px-4 py-3 font-semibold">Student</th>
                <th className="px-4 py-3 font-semibold">Class & Department</th>
                <th className="px-4 py-3 text-center font-semibold">Attendance</th>
                <th className="px-4 py-3 text-center font-semibold">Missed Days</th>
                <th className="px-4 py-3 font-semibold">Parent Contact</th>
                <th className="px-4 py-3 text-right font-semibold">Notify Parent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {warnings.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-4 py-10 text-center text-muted-foreground">
                    No students currently below the {attendanceLimit}% school attendance threshold.
                  </td>
                </tr>
              ) : (
                warnings.map((w) => (
                  <tr key={w.id} className="hover:bg-accent/20 transition-colors">
                    <td className="px-4 py-3 font-semibold text-foreground">{w.studentName}</td>
                    <td className="px-4 py-3 text-muted-foreground">{w.level} • {w.course}</td>
                    <td className="px-4 py-3 text-center font-bold text-[color:var(--risk-high)]">{w.attendanceRate}%</td>
                    <td className="px-4 py-3 text-center font-bold text-foreground">{w.consecutiveMissed} days</td>
                    <td className="px-4 py-3 text-muted-foreground">{w.parentPhone}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        disabled={isSubmitting !== null}
                        onClick={() => dispatchWarning(w)}
                        className="inline-flex h-8 items-center justify-center gap-1 rounded bg-primary px-3 text-[10px] font-bold text-primary-foreground hover:bg-primary/90 cursor-pointer disabled:opacity-50"
                      >
                        {isSubmitting === w.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                        <span>Send SMS Alert</span>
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
  );
}
