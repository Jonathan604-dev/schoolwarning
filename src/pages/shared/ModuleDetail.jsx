import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { BookOpen, Users, Calendar, Award, ShieldAlert, AlertTriangle, ArrowLeft, User } from "lucide-react";

export default function ModuleDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  // Mock module details resolved by ID
  const [module] = useState({
    id: id || "m1",
    code: "CS-301",
    name: "Database Systems",
    department: "Computer Science",
    campus: "G.S NYAGATARE Main School",
    facultyName: "Patrick Mugisha",
    enrolledCount: 42,
    avgAttendance: 88,
    avgGrade: 68,
    highRiskCount: 2,
    semester: "Spring 2026",
    students: [
      { id: 1, name: "David Mugisha", email: "david.mugisha@student.gsnyagatare.rw", attendance: 72, grade: 52, riskLevel: "High" },
      { id: 2, name: "Olivier Rukundo", email: "olivier.rukundo@student.gsnyagatare.rw", attendance: 76, grade: 68, riskLevel: "Medium" },
      { id: 3, name: "Aimable Nshuti", email: "aimable.nshuti@student.gsnyagatare.rw", attendance: 79, grade: 62, riskLevel: "Medium" },
      { id: 4, name: "Clarisse Umuhoza", email: "clarisse@student.gsnyagatare.rw", attendance: 96, grade: 84, riskLevel: "Low" },
    ]
  });

  return (
    <div className="space-y-6">
      {/* Back button */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex h-8 items-center gap-1.5 rounded border border-border bg-card px-3 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to List
        </button>
        <span className="text-xs font-bold text-muted-foreground uppercase font-mono">ID: {module.id}</span>
      </div>

      {/* Main Banner */}
      <div className="flex flex-col gap-1.5 bg-[color:var(--uk-blue)]/5 border border-[color:var(--uk-blue)]/10 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <BookOpen className="h-6 w-6 text-primary" />
          <span className="text-sm font-bold font-mono text-primary uppercase tracking-wider">{module.code}</span>
        </div>
        <h1 className="text-2xl font-bold text-foreground mt-0.5">{module.name}</h1>
        <p className="text-xs text-muted-foreground">
          Assigned to **{module.department} Department** • Semester: **{module.semester}** • Campus: **{module.campus}**
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <Users className="h-5.5 w-5.5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">Total Enrolls</span>
            <span className="text-lg font-black text-foreground">{module.enrolledCount} Students</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <Calendar className="h-5.5 w-5.5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">Avg Attendance</span>
            <span className="text-lg font-black text-foreground">{module.avgAttendance}% Ratio</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <Award className="h-5.5 w-5.5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">Avg Class Score</span>
            <span className="text-lg font-black text-foreground">{module.avgGrade}% Mark</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <ShieldAlert className="h-5.5 w-5.5 text-[color:var(--risk-high)]" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">AI Risks Flagged</span>
            <span className="text-lg font-black text-[color:var(--risk-high)]">{module.highRiskCount} Flags</span>
          </div>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Left Side: Assigned Faculty Card */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <User className="h-5 w-5 text-primary" />
            <h3 className="text-sm font-bold text-foreground">Assigned Faculty Member</h3>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary text-base font-extrabold shrink-0">
              {module.facultyName?.[0] || "F"}
            </div>
            <div>
              <h4 className="text-sm font-bold text-foreground leading-snug">{module.facultyName}</h4>
              <span className="text-[10px] text-muted-foreground block mt-0.5">G.S NYAGATARE CS Lecturer</span>
            </div>
          </div>

          <div className="border-t border-border/60 pt-4 text-xs text-muted-foreground">
            <p className="leading-relaxed">
              Lecturer is responsible for submitting weekly attendance roll sheets and recording midterm academic weights.
            </p>
          </div>
        </div>

        {/* Right Side: Enrolled Student Registry */}
        <div className="md:col-span-2 rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Users className="h-5 w-5 text-primary" />
            <h3 className="text-sm font-bold text-foreground">Enrolled Students Roster</h3>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border text-xs">
              <thead className="bg-muted/30">
                <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                  <th className="px-3 py-2 font-semibold">Student Name</th>
                  <th className="px-3 py-2 text-center font-semibold">Attendance</th>
                  <th className="px-3 py-2 text-center font-semibold">Mid-Term Grade</th>
                  <th className="px-3 py-2 text-center font-semibold">AI Risk Level</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-card">
                {module.students.map((st) => (
                  <tr key={st.id} className="hover:bg-accent/20 transition-colors">
                    <td className="px-3 py-3 font-semibold text-foreground">
                      <div>
                        <span className="block text-foreground">{st.name}</span>
                        <span className="block text-[9px] text-muted-foreground">{st.email}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-center text-foreground font-semibold">{st.attendance}%</td>
                    <td className="px-3 py-3 text-center text-foreground font-bold">{st.grade}%</td>
                    <td className="px-3 py-3 text-center">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${st.riskLevel === "High"
                          ? "bg-[color:var(--risk-high)]/15 text-[color:var(--risk-high)]"
                          : st.riskLevel === "Medium"
                            ? "bg-[color:var(--risk-medium)]/20 text-[color:var(--risk-medium)]"
                            : "bg-[color:var(--risk-low)]/15 text-[color:var(--risk-low)]"
                        }`}>
                        {st.riskLevel === "High" && <ShieldAlert className="h-2.5 w-2.5" />}
                        {st.riskLevel === "Medium" && <AlertTriangle className="h-2.5 w-2.5" />}
                        {st.riskLevel}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
