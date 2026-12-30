import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { User, Mail, Phone, BookOpen, Users, Calendar, Award, ArrowLeft, Shield, Sparkles, Loader2 } from "lucide-react";
import { teacherAPI } from "@/lib/api";
import { toast } from "sonner";
import { percent } from "@/lib/results";

export default function TeacherDetail() {
  const { id } = useParams();
  const [teacher, setTeacher] = useState(null);
  const [loading, setLoading] = useState(true);

  // Fetch teacher details from Neon PG
  const loadTeacherDetails = async () => {
    try {
      const res = await teacherAPI.getById(id);
      if (res.success && res.teacher) {
        setTeacher(res.teacher);
      } else {
        toast.error("Failed to retrieve faculty records.");
      }
    } catch (err) {
      toast.error("An error occurred while communicating with G.S NYAGATARE servers.");
    } finally {
      setLoading(false);
    }
  };

  // Live WebSocket reloads & initial fetching
  useEffect(() => {
    loadTeacherDetails();

    const handleSocketChange = (e) => {
      const payload = e.detail;
      if (
        payload &&
        (payload.type === "teacher_change" ||
          payload.type === "student_change" ||
          payload.type === "module_change" ||
          payload.type === "marks_change")
      ) {
        loadTeacherDetails();
      }
    };

    window.addEventListener("GSN_db_change", handleSocketChange);
    return () => {
      window.removeEventListener("GSN_db_change", handleSocketChange);
    };
  }, [id]);

  if (loading) {
    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center gap-3">
        <Loader2 className="h-10 w-10 text-primary animate-spin" />
        <p className="text-sm text-muted-foreground font-medium animate-pulse">
          Retrieving academic registers and class results...
        </p>
      </div>
    );
  }

  if (!teacher) {
    return (
      <div className="text-center py-12">
        <h2 className="text-lg font-bold text-foreground">Teacher Profile Not Found</h2>
        <p className="text-xs text-muted-foreground mt-1">This faculty member does not exist or has been removed.</p>
        <Link
          to="/admin/teachers"
          className="inline-flex h-8 items-center gap-1.5 rounded border border-border bg-card px-3 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer mt-4"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Teachers
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Back Button */}
      <div className="flex items-center justify-between">
        <Link
          to="/admin/teachers"
          className="inline-flex h-8 items-center gap-1.5 rounded border border-border bg-card px-3 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Teachers
        </Link>
        <span className="text-xs font-bold text-muted-foreground uppercase font-mono bg-card px-2.5 py-1 rounded border border-border">
          REGISTRY ID: {teacher.id}
        </span>
      </div>

      {/* Main Banner Header */}
      <div className="flex flex-col gap-4 bg-card border border-border rounded-xl p-6 shadow-sm md:flex-row md:items-center md:justify-between transition-all">
        <div className="flex items-center gap-4">
          <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary border-2 border-primary/20 shadow-md shrink-0">
            <span className="text-2xl font-extrabold">{teacher.name?.[0]}</span>
            <div className="absolute bottom-0 right-0 rounded-full bg-primary p-0.5 text-primary-foreground shadow-sm">
              <Shield className="h-3 w-3" />
            </div>
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground leading-snug">{teacher.name}</h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Teacher, {teacher.department}
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <span className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider bg-[color:var(--uk-blue)]/10 text-[color:var(--uk-blue)]">
            {teacher.campus} Campus
          </span>
          <span className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider bg-[color:var(--risk-low)]/10 text-[color:var(--risk-low)]">
            {teacher.status}
          </span>
        </div>
      </div>

      {/* Metric Scorecards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center gap-4 hover:border-primary/30 transition-colors">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <Users className="h-5.5 w-5.5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">Students</span>
            <span className="text-lg font-black text-foreground">{teacher.studentsCount}</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center gap-4 hover:border-primary/30 transition-colors">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <Calendar className="h-5.5 w-5.5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">Recorded Attendance</span>
            <span className="text-lg font-black text-foreground">{percent(teacher.avgAttendance)}</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center gap-4 hover:border-primary/30 transition-colors">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <Award className="h-5.5 w-5.5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">Active Courses</span>
            <span className="text-lg font-black text-foreground">{teacher.modules.length}</span>
          </div>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Left Side: Faculty Contact Info Card */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4 h-fit">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <User className="h-5 w-5 text-primary" />
            <h3 className="text-sm font-bold text-foreground">Contact Registry</h3>
          </div>

          <div className="space-y-3.5 text-xs text-muted-foreground">
            <div>
              <span className="block text-[10px] font-bold uppercase text-muted-foreground mb-0.5">Email Address</span>
              <div className="flex items-center gap-2 text-foreground font-semibold">
                <Mail className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="truncate">{teacher.email}</span>
              </div>
            </div>
            <div>
              <span className="block text-[10px] font-bold uppercase text-muted-foreground mb-0.5">Phone Contact</span>
              <div className="flex items-center gap-2 text-foreground font-semibold">
                <Phone className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>{teacher.phone}</span>
              </div>
            </div>
            <div>
              <span className="block text-[10px] font-bold uppercase text-muted-foreground mb-0.5">G.S NYAGATARE Faculty Placement</span>
              <div className="flex items-center gap-2 text-foreground font-semibold">
                <Shield className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>{teacher.department} / {teacher.campus}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side: Assigned Modules Table */}
        <div className="md:col-span-2 rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <BookOpen className="h-5 w-5 text-primary" />
            <h3 className="text-sm font-bold text-foreground">Assigned Classroom Registers</h3>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border text-xs">
              <thead className="bg-muted/30">
                <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                  <th className="px-3 py-2 font-semibold">Course Code</th>
                  <th className="px-3 py-2 font-semibold">Module Title</th>
                  <th className="px-3 py-2 text-center font-semibold">Enrollment</th>
                  <th className="px-3 py-2 text-center font-semibold">Attendance Ratio</th>
                  <th className="px-3 py-2 text-center font-semibold">Avg Class Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-card">
                {teacher.modules && teacher.modules.length > 0 ? (
                  teacher.modules.map((m, i) => (
                    <tr key={i} className="hover:bg-accent/20 transition-colors">
                      <td className="px-3 py-3 font-semibold font-mono text-primary">{m.code}</td>
                      <td className="px-3 py-3 font-semibold text-foreground">{m.name}</td>
                      <td className="px-3 py-3 text-center text-foreground font-semibold">{m.enrolled} Students</td>
                      <td className="px-3 py-3 text-center text-foreground font-semibold">{percent(m.avgAttendance)}</td>
                      <td className="px-3 py-3 text-center text-foreground font-bold">{percent(m.avgGrade)}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="5" className="px-3 py-6 text-center text-muted-foreground italic">
                      No active classroom registers are allocated to this lecturer.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
