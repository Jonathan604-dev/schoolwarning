import { useState, useEffect } from "react";
import {
  Search,
  Filter,
  ShieldAlert,
  AlertTriangle,
  X,
  Eye,
  Loader2,
  HeartHandshake,
  Lock,
  CheckCircle2,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { useStudentStore } from "@/stores/studentStore";
import { useModuleStore } from "@/stores/moduleStore";
import { studentAPI } from "@/lib/api";

export default function Students() {
  const navigate = useNavigate();
  const { students, loading: studentsLoading, fetchStudents } = useStudentStore();
  const { modules, fetchModules } = useModuleStore();

  useEffect(() => {
    fetchStudents();
    fetchModules();
  }, [fetchStudents, fetchModules]);

  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("all");
  const [supportModalStudent, setSupportModalStudent] = useState(null);
  const [supportForm, setSupportForm] = useState({
    type: "Academic Support & Guidance",
    note: "",
  });

  const handleSupportSubmit = async (e) => {
    e.preventDefault();
    if (!supportModalStudent || !supportForm.note.trim()) return;
    try {
      const res = await studentAPI.intervene(
        supportModalStudent.id,
        supportForm.type,
        supportForm.note.trim()
      );
      if (res?.success) {
        toast.success(`${supportForm.type} saved for ${supportModalStudent.name}!`);
        setSupportModalStudent(null);
        setSupportForm({ type: "Academic Support & Guidance", note: "" });
      }
    } catch (err) {
      toast.error("Failed to record follow-up: " + err.message);
    }
  };

  const handleReviewAndNotify = async (s) => {
    try {
      const res = await studentAPI.reviewWarning(s.id, { notifyParent: true });
      if (res?.success) {
        toast.success(res.message);
        fetchStudents();
      }
    } catch (err) {
      toast.error("Failed to review & notify: " + err.message);
    }
  };

  const filteredStudents = students.filter((s) => {
    const matchesSearch =
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.email.toLowerCase().includes(search.toLowerCase()) ||
      (s.regNo || "").toLowerCase().includes(search.toLowerCase());
    const matchesCourse = courseFilter === "all" || s.moduleId === courseFilter;
    return matchesSearch && matchesCourse;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Assigned Students Roster</h1>
        <p className="text-sm text-muted-foreground">
          Monitor academic progress, attendance trends, repeated absences, and log academic guidance or parent interventions for students in your assigned classes.
        </p>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-xs text-muted-foreground">
        <Lock className="h-4 w-4 text-primary shrink-0" />
        <span>
          <strong className="text-foreground">Assigned Scope Enforced:</strong> Showing only learners enrolled in your assigned classes/subjects.
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-card p-4 rounded-xl border border-border">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search assigned students by name, reg no, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-4 text-xs text-foreground focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
          >
            <option value="all">All Assigned Subjects</option>
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.code} — {m.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Roster Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border text-xs">
            <thead className="bg-muted/30">
              <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                <th className="px-4 py-3 font-semibold">Student</th>
                <th className="px-4 py-3 font-semibold">Subject & Class</th>
                <th className="px-4 py-3 text-center font-semibold">Attendance</th>
                <th className="px-4 py-3 text-center font-semibold">Academic Progress</th>
                <th className="px-4 py-3 text-center font-semibold">Early Warning</th>
                <th className="px-4 py-3 text-right font-semibold">Support & Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {studentsLoading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-muted-foreground">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
                  </td>
                </tr>
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-muted-foreground">
                    No assigned students matched your filter criteria.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((s) => (
                  <tr key={s.id} className="hover:bg-accent/20">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">{s.name}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {s.regNo || s.email} • Parent: {s.parentName || "Linked Guardian"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {s.courseName || "Assigned Subject"} ({s.level})
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={`font-bold ${s.attendance < 80 ? "text-[color:var(--risk-high)]" : "text-foreground"}`}>
                        {s.attendance}%
                      </span>
                      {s.missedDays >= 3 && (
                        <div className="text-[10px] font-semibold text-red-600">{s.missedDays} missed</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="font-bold text-foreground">{s.avgGrade}%</span>
                      <div className="text-[10px] text-muted-foreground">
                        CAT {s.cat || 0} + Exam {s.exam || 0}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          s.riskLevel === "High"
                            ? "bg-[color:var(--risk-high)]/15 text-[color:var(--risk-high)]"
                            : s.riskLevel === "Medium"
                            ? "bg-[color:var(--risk-medium)]/15 text-[color:var(--risk-medium)]"
                            : "bg-[color:var(--risk-low)]/15 text-[color:var(--risk-low)]"
                        }`}
                      >
                        {s.riskLevel === "High" && <ShieldAlert className="h-3 w-3" />}
                        {s.riskLevel === "Medium" && <AlertTriangle className="h-3 w-3" />}
                        {s.riskLevel}
                      </span>
                      {s.warningReviewed && (
                        <div className="text-[10px] text-emerald-600 font-semibold mt-0.5">Reviewed ✓</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => navigate(`/teacher/students/${s.id}`)}
                          className="p-1.5 rounded border border-border text-muted-foreground hover:text-primary cursor-pointer"
                          title="View Student Progress & History"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            setSupportModalStudent(s);
                            setSupportForm({ type: "Academic Support & Guidance", note: "" });
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded border border-border bg-background px-2.5 text-[11px] font-semibold hover:bg-muted cursor-pointer"
                          title="Record Intervention, Guidance, Call, or Meeting"
                        >
                          <HeartHandshake className="h-3 w-3 text-emerald-600" /> Support / Call
                        </button>
                        {s.riskLevel !== "Low" && (
                          <button
                            onClick={() => handleReviewAndNotify(s)}
                            className="inline-flex h-7 items-center gap-1 rounded bg-primary px-2.5 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                            title="Review warning and notify parent via SMS"
                          >
                            {s.warningReviewed ? <Send className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                            Review & SMS
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Support / Follow-Up / Parent Call Modal */}
      {supportModalStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">Record Follow-Up for {supportModalStudent.name}</h2>
              <button onClick={() => setSupportModalStudent(null)} className="text-muted-foreground hover:text-foreground cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSupportSubmit} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Follow-Up Category</label>
                <select
                  value={supportForm.type}
                  onChange={(e) => setSupportForm({ ...supportForm, type: e.target.value })}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  <option value="Academic Support & Guidance">Academic Support & Guidance</option>
                  <option value="Parent Phone Call">Parent Phone Call</option>
                  <option value="Parent-Teacher Meeting">Parent-Teacher Meeting</option>
                  <option value="Counseling Referral">Counseling Referral</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Activity Notes *</label>
                <textarea
                  rows={4}
                  required
                  placeholder="Describe tutoring plan, academic guidance given, or parent conversation outcome..."
                  value={supportForm.note}
                  onChange={(e) => setSupportForm({ ...supportForm, note: e.target.value })}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground resize-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setSupportModalStudent(null)} className="rounded-md border border-border px-4 py-2 text-xs font-semibold text-muted-foreground cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer">
                  Save Activity
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
