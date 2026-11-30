import { useEffect } from "react";
import { BookOpen, Users, Calendar, Award, ShieldAlert, Lock, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useModuleStore } from "@/stores/moduleStore";

export default function Modules() {
  const { modules, fetchModules, loading } = useModuleStore();

  useEffect(() => {
    fetchModules();
  }, [fetchModules]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Assigned Classes & Subjects</h1>
          <p className="text-sm text-muted-foreground">
            View classes and subjects assigned to you by the School Administrator (Head Teacher).
          </p>
        </div>
        <Link
          to="/teacher/reports"
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Export Class Reports <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-xs text-muted-foreground">
        <Lock className="h-4 w-4 text-primary shrink-0" />
        <span>
          <strong className="text-foreground">Role Scope:</strong> Teachers only view and manage attendance, marks, and follow-ups for classes and subjects assigned to them. Class creation and teacher assignments are controlled by the School Administrator.
        </span>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-muted-foreground">Loading assigned subjects...</div>
      ) : modules.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center text-xs text-muted-foreground">
          No classes or subjects are currently assigned to your account.
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {modules.map((m) => (
            <div key={m.id} className="rounded-xl border border-border bg-card p-5 shadow-sm flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="rounded bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-bold text-primary">
                    {m.code}
                  </span>
                  <span className="text-[11px] font-semibold text-muted-foreground">{m.level || "Senior 1"}</span>
                </div>
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-primary shrink-0" /> {m.name}
                </h3>
                <p className="text-xs text-muted-foreground">{m.department} • {m.semester}</p>
              </div>

              <div className="grid grid-cols-3 gap-2 border-y border-border/60 py-3 text-center text-xs">
                <div>
                  <span className="text-[10px] text-muted-foreground block">Students</span>
                  <span className="font-bold text-foreground inline-flex items-center gap-1"><Users className="h-3 w-3" /> {m.enrolled || 0}</span>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground block">Attendance</span>
                  <span className="font-bold text-foreground inline-flex items-center gap-1"><Calendar className="h-3 w-3" /> {m.avgAttendance ?? 100}%</span>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground block">Avg Marks</span>
                  <span className="font-bold text-foreground inline-flex items-center gap-1"><Award className="h-3 w-3 text-amber-500" /> {m.avgGrade ?? 0}%</span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className={`inline-flex items-center gap-1 font-semibold ${m.atRisk > 0 ? "text-[color:var(--risk-high)]" : "text-emerald-600"}`}>
                  <ShieldAlert className="h-3.5 w-3.5" /> {m.atRisk || 0} high-risk warnings
                </span>
                <div className="flex gap-2">
                  <Link to="/teacher/attendance" className="text-primary font-semibold hover:underline">Attendance</Link>
                  <Link to="/teacher/marks" className="text-primary font-semibold hover:underline">Marks</Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
