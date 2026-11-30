import { useEffect, useState } from "react";
import {
  BookOpen,
  Users,
  ShieldAlert,
  Calendar,
  AlertTriangle,
  ArrowRight,
  HeartHandshake,
  Award,
  CheckCircle2,
  ClipboardList,
} from "lucide-react";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import StatCard from "@/components/shared/StatCard";
import { useStudentStore } from "@/stores/studentStore";
import { useModuleStore } from "@/stores/moduleStore";
import { useAuthStore } from "@/stores/authStore";
import { parentAPI, studentAPI, settingsAPI } from "@/lib/api";

export default function Dashboard() {
  const { students, fetchStudents } = useStudentStore();
  const { modules, fetchModules } = useModuleStore();
  const { user } = useAuthStore();
  const [parents, setParents] = useState([]);
  const [interventions, setInterventions] = useState([]);
  const [attendanceLimit, setAttendanceLimit] = useState(80);

  useEffect(() => {
    fetchStudents();
    fetchModules();
    parentAPI.getAll().then((r) => r?.success && setParents(r.parents || [])).catch(() => {});
    studentAPI.getRecentInterventions().then((r) => r?.success && setInterventions(r.interventions || [])).catch(() => {});
    settingsAPI.get().then((r) => r?.settings?.attendanceLimit && setAttendanceLimit(Number(r.settings.attendanceLimit))).catch(() => {});
  }, [fetchStudents, fetchModules]);

  const activeModulesCount = modules.length;
  const studentsCount = students.length;
  const flaggedStudents = students.filter((s) => s.riskLevel === "High" || s.riskLevel === "Medium");
  const repeatedAbsenceStudents = students.filter((s) => Number(s.attendance) < attendanceLimit);
  const avgAttendance = studentsCount
    ? Math.round(students.reduce((acc, s) => acc + parseFloat(s.attendance || 0), 0) / studentsCount)
    : 0;

  const handleReviewAndNotify = async (s) => {
    try {
      const res = await studentAPI.reviewWarning(s.id, { notifyParent: true });
      if (res?.success) {
        toast.success(res.message);
        fetchStudents();
        studentAPI.getRecentInterventions().then((r) => r?.success && setInterventions(r.interventions || [])).catch(() => {});
      }
    } catch (err) {
      toast.error("Warning action failed: " + err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between bg-[color:var(--uk-blue)]/5 border border-[color:var(--uk-blue)]/10 rounded-2xl p-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Welcome back, {user?.name || "Teacher"}
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Teacher Workspace • <strong>{user?.department || "Assigned Subjects"}</strong> — Record daily attendance, enter CAT & exam marks, review warnings before parent SMS, and coordinate support.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/teacher/attendance"
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <Calendar className="h-3.5 w-3.5" /> Record Daily Attendance
          </Link>
          <Link
            to="/teacher/marks"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3.5 text-xs font-semibold text-foreground hover:bg-accent"
          >
            <Award className="h-3.5 w-3.5 text-amber-500" /> Enter CAT / Exam Marks
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={BookOpen} label="Assigned Subjects" value={activeModulesCount} accent="primary" />
        <StatCard icon={Users} label="Assigned Students" value={studentsCount} accent="success" />
        <StatCard icon={ShieldAlert} label="Warnings to Review" value={flaggedStudents.length} accent="danger" />
        <StatCard icon={Calendar} label="Class Avg Attendance" value={`${avgAttendance}%`} accent="secondary" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Early Warnings Pending Review */}
        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-2 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-[color:var(--risk-high)]" />
              <h2 className="text-base font-bold text-foreground">Early-Warning Alerts (Assigned Students)</h2>
            </div>
            <Link to="/teacher/analysis" className="text-xs font-semibold text-primary hover:underline flex items-center gap-1">
              Review Warnings <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border text-xs">
              <thead className="bg-muted/30">
                <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                  <th className="px-3 py-2 font-semibold">Student</th>
                  <th className="px-3 py-2 font-semibold">Subject & Class</th>
                  <th className="px-3 py-2 font-semibold">Reason</th>
                  <th className="px-3 py-2 text-center font-semibold">Review Status</th>
                  <th className="px-3 py-2 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-card">
                {flaggedStudents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-6 text-muted-foreground">
                      No early-warning flags in your assigned classes.
                    </td>
                  </tr>
                ) : (
                  flaggedStudents.map((st) => (
                    <tr key={st.id} className="hover:bg-accent/20">
                      <td className="px-3 py-3 font-semibold text-foreground">{st.name}</td>
                      <td className="px-3 py-3 text-muted-foreground">{st.courseName || "Assigned Subject"} ({st.level})</td>
                      <td className="px-3 py-3 text-muted-foreground">
                        Att: {st.attendance}% | Avg: {st.avgGrade}%
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${st.warningReviewed ? "bg-emerald-500/10 text-emerald-600" : "bg-amber-500/10 text-amber-600"}`}>
                          {st.warningReviewed ? "Reviewed" : "Needs Review"}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          onClick={() => handleReviewAndNotify(st)}
                          className="inline-flex h-7 items-center gap-1 rounded bg-primary px-2.5 text-[10px] font-bold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Review & Notify Parent
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Repeated Absences & Parent Feedback */}
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <h3 className="text-sm font-bold text-foreground">Repeated Absences (&lt;{attendanceLimit}%)</h3>
              <Link to="/teacher/attendance" className="text-[11px] font-semibold text-primary hover:underline">Register</Link>
            </div>
            {repeatedAbsenceStudents.length === 0 ? (
              <p className="text-xs text-muted-foreground">All assigned learners above {attendanceLimit}%.</p>
            ) : (
              repeatedAbsenceStudents.map((s) => (
                <div key={s.id} className="rounded-lg border border-border bg-background p-2.5 text-xs flex justify-between items-center">
                  <div>
                    <div className="font-bold text-foreground">{s.name}</div>
                    <div className="text-[11px] text-muted-foreground">{s.missedDays || 3}+ missed days</div>
                  </div>
                  <span className="font-bold text-[color:var(--risk-high)]">{s.attendance}%</span>
                </div>
              ))
            )}
          </div>

          <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <div className="flex items-center gap-1.5">
                <HeartHandshake className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-bold text-foreground">Parent Communication ({parents.length})</h3>
              </div>
              <Link to="/teacher/parents" className="text-[11px] font-semibold text-primary hover:underline">Open</Link>
            </div>
            <p className="text-xs text-muted-foreground">
              {parents.filter((p) => (p.feedback || []).length > 0).length} parent message threads in your assigned classes.
            </p>
            <div className="pt-1 flex items-center gap-2 text-xs text-muted-foreground">
              <ClipboardList className="h-4 w-4 text-emerald-600" />
              <span>{interventions.length} teacher follow-ups recorded</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
