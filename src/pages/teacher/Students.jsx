import { useState, useEffect, useMemo } from "react";
import {
  Search,
  Filter,
  ShieldAlert,
  AlertTriangle,
  X,
  Eye,
  Loader2,
  HeartHandshake,
  CheckCircle2,
  Send,
  UserPlus,
  BookOpen,
  LayoutGrid,
  List,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { useStudentStore } from "@/stores/studentStore";
import { useModuleStore } from "@/stores/moduleStore";
import { studentAPI } from "@/lib/api";

const CLASS_LEVELS = [
  "Senior 1",
  "Senior 2",
  "Senior 3",
  "Senior 4",
  "Senior 5",
  "Senior 6",
  "Primary 4",
  "Primary 5",
  "Primary 6",
];

export default function Students() {
  const navigate = useNavigate();
  const { students, loading: studentsLoading, fetchStudents } = useStudentStore();
  const { modules, fetchModules } = useModuleStore();

  useEffect(() => {
    fetchStudents();
    fetchModules();
    const onDbChange = (e) => {
      if (e?.detail?.type === "student_change" || e?.detail?.type === "module_change") {
        fetchStudents();
        fetchModules();
      }
    };
    window.addEventListener("GSN_db_change", onDbChange);
    return () => window.removeEventListener("GSN_db_change", onDbChange);
  }, [fetchStudents, fetchModules]);

  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("all");
  const [viewMode, setViewMode] = useState("grouped"); // "grouped" (class per class) | "table"

  // Support / intervention modal state
  const [supportModalStudent, setSupportModalStudent] = useState(null);
  const [supportForm, setSupportForm] = useState({
    type: "Academic Support & Guidance",
    note: "",
  });

  // Register student modal state
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [registerForm, setRegisterForm] = useState({
    name: "",
    email: "",
    regNo: "",
    moduleId: "",
    level: "Senior 1",
    department: "Mathematics & Sciences",
    attendance: 90,
    avgGrade: 75,
    parentName: "",
    parentPhone: "",
  });

  const openRegisterModal = (preselectedModuleId = "") => {
    const targetMod =
      modules.find((m) => m.id === preselectedModuleId) ||
      modules.find((m) => m.id === courseFilter) ||
      modules[0];

    setRegisterForm({
      name: "",
      email: "",
      regNo: "",
      moduleId: targetMod?.id || "",
      level: targetMod?.level || "Senior 1",
      department: targetMod?.department || "Mathematics & Sciences",
      attendance: 90,
      avgGrade: 75,
      parentName: "",
      parentPhone: "",
    });
    setIsRegisterOpen(true);
  };

  const handleModuleSelectChange = (modId) => {
    const targetMod = modules.find((m) => m.id === modId);
    setRegisterForm((prev) => ({
      ...prev,
      moduleId: modId,
      level: targetMod?.level || prev.level,
      department: targetMod?.department || prev.department,
    }));
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!registerForm.name.trim() || !registerForm.email.trim()) {
      toast.error("Student full name and email are required.");
      return;
    }
    if (!registerForm.moduleId) {
      toast.error("Please select or create a class first before registering a student.");
      return;
    }

    setRegistering(true);
    try {
      const res = await studentAPI.create({
        name: registerForm.name.trim(),
        email: registerForm.email.trim(),
        regNo: registerForm.regNo.trim() || undefined,
        moduleId: registerForm.moduleId,
        level: registerForm.level,
        department: registerForm.department,
        attendance: Number(registerForm.attendance || 90),
        avgGrade: Number(registerForm.avgGrade || 75),
        parentName: registerForm.parentName.trim() || undefined,
        parentPhone: registerForm.parentPhone.trim() || undefined,
      });

      if (res?.success) {
        toast.success(
          `${res.student.name} registered! Reg No: ${res.student.regNo} • ID: ${res.student.id}`
        );
        setIsRegisterOpen(false);
        fetchStudents();
        fetchModules();
      } else {
        toast.error(res?.message || "Failed to register student.");
      }
    } catch (err) {
      toast.error("Failed to register student: " + err.message);
    } finally {
      setRegistering(false);
    }
  };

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

  const studentBelongsToModule = (s, modId) => {
    if (s.moduleId === modId) return true;
    return Array.isArray(s.enrolledModuleIds) && s.enrolledModuleIds.includes(modId);
  };

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      const matchesSearch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.regNo || "").toLowerCase().includes(q) ||
        (s.id || "").toLowerCase().includes(q);
      const matchesCourse = courseFilter === "all" || studentBelongsToModule(s, courseFilter);
      return matchesSearch && matchesCourse;
    });
  }, [students, search, courseFilter]);

  const classSections = useMemo(() => {
    const visibleModules =
      courseFilter === "all" ? modules : modules.filter((m) => m.id === courseFilter);
    return visibleModules.map((mod) => ({
      module: mod,
      students: filteredStudents.filter((s) => studentBelongsToModule(s, mod.id)),
    }));
  }, [modules, filteredStudents, courseFilter]);

  const renderStudentRow = (s, classLabel) => (
    <tr key={`${classLabel || "all"}-${s.id}`} className="hover:bg-accent/20">
      <td className="px-4 py-3">
        <div className="font-semibold text-foreground">{s.name}</div>
        <div className="text-[11px] text-muted-foreground">
          <span className="font-mono font-semibold">{s.regNo || "GSN-PENDING"}</span> &bull; ID:{" "}
          <span className="font-mono">{s.id}</span> &bull; Parent: {s.parentName || "Not linked"}
        </div>
      </td>
      {!classLabel && (
        <td className="px-4 py-3 text-muted-foreground">
          {s.courseCode ? `${s.courseCode} — ${s.courseName}` : s.courseName || "Assigned Subject"} ({s.level})
        </td>
      )}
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
          <div className="text-[10px] text-emerald-600 font-semibold mt-0.5">Reviewed &check;</div>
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
              Review &amp; SMS
            </button>
          )}
        </div>
      </td>
    </tr>
  );

  return (
    <div className="space-y-6">
      {/* Header & Register Button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Students &amp; Class Rosters</h1>
          <p className="text-sm text-muted-foreground">
            Register students into your classes and view every learner organized class per class.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openRegisterModal()}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground hover:bg-primary/90 shadow-sm cursor-pointer self-start sm:self-center"
        >
          <UserPlus className="h-4 w-4" /> Register Student
        </button>
      </div>

      {/* Filters & View Toggle */}
      <div className="bg-card p-4 rounded-xl border border-border space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search students by name, reg no, ID, or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-4 text-xs text-foreground focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <select
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
                className="rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="all">All My Classes ({modules.length})</option>
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} — {m.name} ({m.level})
                  </option>
                ))}
              </select>
            </div>

            <div className="inline-flex rounded-lg border border-border bg-background p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode("grouped")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-semibold cursor-pointer ${
                  viewMode === "grouped"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Class by Class
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-semibold cursor-pointer ${
                  viewMode === "table"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <List className="h-3.5 w-3.5" /> All Table
              </button>
            </div>
          </div>
        </div>

        {/* Clickable Quick Class Filter Tabs */}
        {modules.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/60">
            <button
              type="button"
              onClick={() => setCourseFilter("all")}
              className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                courseFilter === "all"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              All Classes ({students.length})
            </button>
            {modules.map((m) => {
              const count = students.filter((s) => studentBelongsToModule(s, m.id)).length;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCourseFilter(m.id)}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                    courseFilter === m.id
                      ? "bg-secondary text-secondary-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {m.code} &bull; {m.level} ({count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Content: Class-by-Class Grouped View OR Flat Table */}
      {studentsLoading && students.length === 0 ? (
        <div className="rounded-xl border border-border bg-card py-12 text-center text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
        </div>
      ) : viewMode === "grouped" ? (
        classSections.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center space-y-2">
            <BookOpen className="h-8 w-8 mx-auto text-muted-foreground/60" />
            <p className="text-sm font-bold text-foreground">No classes created yet</p>
            <p className="text-xs text-muted-foreground">
              Create a class under My Classes first, then register learners into it.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {classSections.map(({ module: mod, students: classStudents }) => (
              <div
                key={mod.id}
                className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
              >
                <div className="bg-primary/5 border-b border-border px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
                      <BookOpen className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-extrabold text-primary bg-primary/10 px-2 py-0.5 rounded">
                          {mod.code}
                        </span>
                        <h2 className="text-sm font-extrabold text-foreground">{mod.name}</h2>
                        <span className="rounded-full bg-secondary/15 px-2.5 py-0.5 text-[10px] font-bold text-secondary">
                          {mod.level}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {mod.department} &bull; {mod.semester} &bull;{" "}
                        <strong className="text-foreground">{classStudents.length}</strong> students
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openRegisterModal(mod.id)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-secondary px-3 text-[11px] font-bold text-secondary-foreground hover:bg-secondary/90 cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Add Student to {mod.code}
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-border text-xs">
                    <thead className="bg-muted/30">
                      <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                        <th className="px-4 py-2.5 font-semibold">Student</th>
                        <th className="px-4 py-2.5 text-center font-semibold">Attendance</th>
                        <th className="px-4 py-2.5 text-center font-semibold">Academic Progress</th>
                        <th className="px-4 py-2.5 text-center font-semibold">Early Warning</th>
                        <th className="px-4 py-2.5 text-right font-semibold">Support &amp; Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border bg-card">
                      {classStudents.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                            No students registered in {mod.code} yet. Click &ldquo;Add Student to {mod.code}&rdquo; above to enroll a learner.
                          </td>
                        </tr>
                      ) : (
                        classStudents.map((s) => renderStudentRow(s, mod.id))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border text-xs">
              <thead className="bg-muted/30">
                <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Subject &amp; Class</th>
                  <th className="px-4 py-3 text-center font-semibold">Attendance</th>
                  <th className="px-4 py-3 text-center font-semibold">Academic Progress</th>
                  <th className="px-4 py-3 text-center font-semibold">Early Warning</th>
                  <th className="px-4 py-3 text-right font-semibold">Support &amp; Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-card">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-muted-foreground">
                      No students matched your filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((s) => renderStudentRow(s, null))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Register Student Modal */}
      {isRegisterOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-primary text-primary-foreground px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Users className="h-5 w-5" />
                <div>
                  <h2 className="text-base font-bold">Register Student in Class</h2>
                  <p className="text-[11px] opacity-90">
                    Generates Reg No &amp; Student ID for /student-enrollment automatically if left blank
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsRegisterOpen(false)}
                className="rounded-lg p-1 hover:bg-white/15 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleRegisterSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Student Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Keza Aline"
                    value={registerForm.name}
                    onChange={(e) => setRegisterForm({ ...registerForm, name: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Student Email *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="e.g. keza.aline@student.gsnyagatare.rw"
                    value={registerForm.email}
                    onChange={(e) => setRegisterForm({ ...registerForm, email: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Assign to Class / Subject *
                  </label>
                  <select
                    required
                    value={registerForm.moduleId}
                    onChange={(e) => handleModuleSelectChange(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    {modules.length === 0 ? (
                      <option value="">No classes created yet</option>
                    ) : (
                      modules.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.code} — {m.name} ({m.level})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Class Level
                  </label>
                  <select
                    value={registerForm.level}
                    onChange={(e) => setRegisterForm({ ...registerForm, level: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    {CLASS_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Reg Number (optional)
                  </label>
                  <input
                    type="text"
                    placeholder="Auto (GSN-2026-...)"
                    value={registerForm.regNo}
                    onChange={(e) => setRegisterForm({ ...registerForm, regNo: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Attendance %
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={registerForm.attendance}
                    onChange={(e) => setRegisterForm({ ...registerForm, attendance: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Average Marks %
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={registerForm.avgGrade}
                    onChange={(e) => setRegisterForm({ ...registerForm, avgGrade: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-secondary block">
                  Parent / Guardian Info (Optional)
                </span>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                      Guardian Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Jean Paul Habimana"
                      value={registerForm.parentName}
                      onChange={(e) => setRegisterForm({ ...registerForm, parentName: e.target.value })}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                      Guardian Phone (+250...)
                    </label>
                    <input
                      type="tel"
                      placeholder="+250 788 ..."
                      value={registerForm.parentPhone}
                      onChange={(e) => setRegisterForm({ ...registerForm, parentPhone: e.target.value })}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  disabled={registering}
                  onClick={() => setIsRegisterOpen(false)}
                  className="rounded-lg border border-border px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-accent cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={registering || modules.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-5 py-2 text-xs font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 cursor-pointer"
                >
                  {registering && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Student
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
                  <option value="Academic Support & Guidance">Academic Support &amp; Guidance</option>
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
