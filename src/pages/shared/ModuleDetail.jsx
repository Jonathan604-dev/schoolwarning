import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  BookOpen,
  Users,
  Calendar,
  Award,
  ShieldAlert,
  AlertTriangle,
  ArrowLeft,
  User,
  Loader2,
  Eye,
} from "lucide-react";
import { toast } from "sonner";
import { moduleAPI } from "@/lib/api";

export default function ModuleDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [moduleData, setModuleData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadModule = useCallback(async () => {
    try {
      const res = await moduleAPI.getById(id);
      if (res?.success && res.module) {
        setModuleData(res.module);
      }
    } catch (err) {
      toast.error("Failed to load class details: " + err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadModule();
    const onDbChange = () => loadModule();
    window.addEventListener("GSN_db_change", onDbChange);
    return () => window.removeEventListener("GSN_db_change", onDbChange);
  }, [loadModule]);

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <span className="text-xs font-semibold">Loading class roster...</span>
      </div>
    );
  }

  if (!moduleData) {
    return (
      <div className="rounded-xl border border-border bg-card p-10 text-center space-y-3">
        <p className="text-sm font-bold text-foreground">Class / Subject not found</p>
        <button
          onClick={() => navigate(-1)}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Go Back
        </button>
      </div>
    );
  }

  const enrolledStudents = moduleData.students || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex h-8 items-center gap-1.5 rounded border border-border bg-card px-3 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Classes
        </button>
        <span className="text-xs font-bold text-muted-foreground uppercase font-mono">
          {moduleData.level} &bull; ID: {moduleData.id}
        </span>
      </div>

      {/* Main Banner */}
      <div className="flex flex-col gap-1.5 bg-primary/5 border border-primary/15 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <BookOpen className="h-6 w-6 text-primary" />
          <span className="text-sm font-bold font-mono text-primary uppercase tracking-wider">
            {moduleData.code}
          </span>
        </div>
        <h1 className="text-2xl font-bold text-foreground mt-0.5">{moduleData.name}</h1>
        <p className="text-xs text-muted-foreground">
          {moduleData.department} &bull; {moduleData.semester} &bull; Level:{" "}
          <strong className="text-foreground">{moduleData.level || "Senior 1"}</strong>
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5 shadow-xs flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
              Students in Class
            </span>
            <span className="text-lg font-black text-foreground">{enrolledStudents.length} Students</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-xs flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary/10 text-secondary shrink-0">
            <Calendar className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
              Avg Attendance
            </span>
            <span className="text-lg font-black text-foreground">{moduleData.avgAttendance ?? 100}%</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-xs flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <Award className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
              Avg Class Marks
            </span>
            <span className="text-lg font-black text-foreground">{moduleData.avgGrade ?? 0}%</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-xs flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-500/10 text-red-600 shrink-0">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
              High Risk Flags
            </span>
            <span className="text-lg font-black text-red-600">{moduleData.atRisk || 0} Flags</span>
          </div>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Left Side: Assigned Teacher Card */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <User className="h-5 w-5 text-primary" />
            <h3 className="text-sm font-bold text-foreground">Assigned Teacher</h3>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary text-base font-extrabold shrink-0">
              {moduleData.teacherName?.[0] || "T"}
            </div>
            <div>
              <h4 className="text-sm font-bold text-foreground leading-snug">
                {moduleData.teacherName || "Class Teacher"}
              </h4>
              <span className="text-[10px] text-muted-foreground block mt-0.5">
                G.S. Nyagatare &bull; {moduleData.department}
              </span>
            </div>
          </div>

          <div className="border-t border-border/60 pt-4 text-xs text-muted-foreground">
            <p className="leading-relaxed">
              Responsible for recording daily roll calls, entering CAT ({moduleData.maxCat || 40}) &amp; Exam ({moduleData.maxExam || 60}) marks, and reviewing early warnings for this class.
            </p>
          </div>
        </div>

        {/* Right Side: Enrolled Students Roster */}
        <div className="md:col-span-2 rounded-xl border border-border bg-card p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              <h3 className="text-sm font-bold text-foreground">
                Students in {moduleData.code} ({enrolledStudents.length})
              </h3>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border text-xs">
              <thead className="bg-muted/30">
                <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                  <th className="px-3 py-2 font-semibold">Student</th>
                  <th className="px-3 py-2 text-center font-semibold">Attendance</th>
                  <th className="px-3 py-2 text-center font-semibold">Avg Marks</th>
                  <th className="px-3 py-2 text-center font-semibold">Risk Status</th>
                  <th className="px-3 py-2 text-right font-semibold">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-card">
                {enrolledStudents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">
                      No students enrolled in this class yet.
                    </td>
                  </tr>
                ) : (
                  enrolledStudents.map((st) => (
                    <tr key={st.id} className="hover:bg-accent/20 transition-colors">
                      <td className="px-3 py-3 font-semibold text-foreground">
                        <div>
                          <span className="block text-foreground">{st.name}</span>
                          <span className="block text-[10px] font-mono text-muted-foreground">
                            {st.regNo || st.id} &bull; {st.email}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center text-foreground font-semibold">
                        {st.attendance}%
                      </td>
                      <td className="px-3 py-3 text-center text-foreground font-bold">
                        {st.avgGrade}%
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                            st.riskLevel === "High"
                              ? "bg-[color:var(--risk-high)]/15 text-[color:var(--risk-high)]"
                              : st.riskLevel === "Medium"
                              ? "bg-[color:var(--risk-medium)]/20 text-[color:var(--risk-medium)]"
                              : "bg-[color:var(--risk-low)]/15 text-[color:var(--risk-low)]"
                          }`}
                        >
                          {st.riskLevel === "High" && <ShieldAlert className="h-2.5 w-2.5" />}
                          {st.riskLevel === "Medium" && <AlertTriangle className="h-2.5 w-2.5" />}
                          {st.riskLevel}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => navigate(`/teacher/student-performance/${st.id}`)}
                          className="p-1.5 rounded border border-border text-muted-foreground hover:text-primary cursor-pointer"
                          title="View Student Progress"
                        >
                          <Eye className="h-3.5 w-3.5" />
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
    </div>
  );
}
