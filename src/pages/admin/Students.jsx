import { useState, useEffect } from "react";
import { Plus, Search, Filter, ShieldAlert, GraduationCap, X, AlertTriangle, Eye, Loader2, TrendingUp, BookOpen, Clock, Trash2, Link, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { studentAPI, departmentAPI, parentAPI } from "@/lib/api";

export default function Students() {
  const navigate = useNavigate();
  const [students, setStudents] = useState([]);
  const [parents, setParents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [riskFilter, setRiskFilter] = useState("all");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [departments, setDepartments] = useState([]);

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    department: "Mathematics & Sciences",
    attendance: 90,
    avgGrade: 75,
    level: "Senior 1",
    regNo: "",
    parentId: "",
  });

  const ENROLLMENT_LINK = `${window.location.origin}/student-enrollment`;

  const copyEnrollmentLink = () => {
    navigator.clipboard.writeText(ENROLLMENT_LINK);
    toast.success("Enrollment link copied to clipboard! Share it with your students.");
  };

  const [isGeneratingPins, setIsGeneratingPins] = useState(false);

  // PINs are only shown once by the server, so they are downloaded straight away.
  const downloadPins = async () => {
    setIsGeneratingPins(true);
    try {
      let res = await studentAPI.generateEnrollmentPins();
      if (res.count === 0) {
        if (!window.confirm("Every student already has a PIN. Create new PINs for all students? The old PINs will stop working.")) return;
        res = await studentAPI.generateEnrollmentPins({ resetAll: true });
      }
      if (res.count === 0) {
        toast.info("There are no students to create PINs for.");
        return;
      }
      const cell = (value) => {
        const text = String(value ?? "");
        return `"${(/^[=+\-@]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
      };
      const rows = [["Name", "Reg No", "Class", "PIN"], ...res.pins.map((p) => [p.name, p.regNo, p.level, p.pin])];
      const csv = rows.map((row) => row.map(cell).join(",")).join("\r\n");
      const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "enrollment-pins.csv";
      link.click();
      URL.revokeObjectURL(url);
      toast.success(`Created ${res.count} PIN(s). Keep the file private: PINs cannot be shown again.`);
    } catch (err) {
      toast.error("Could not create PINs: " + err.message);
    } finally {
      setIsGeneratingPins(false);
    }
  };

  const fetchStudents = async () => {
    try {
      setLoading(true);
      const data = await studentAPI.getAll({ search, riskLevel: riskFilter });
      if (data.success) {
        setStudents(data.students);
      }
    } catch (err) {
      toast.error("Failed to load students: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchDepartments = async () => {
    try {
      const res = await departmentAPI.getAll();
      if (res.success && res.departments) {
        setDepartments(res.departments);
        if (res.departments.length > 0) {
          setFormData((prev) => ({ ...prev, department: res.departments[0].name }));
        }
      }
    } catch (err) {
      console.error("Failed to load departments:", err);
    }
  };

  useEffect(() => {
    fetchStudents();
  }, [search, riskFilter]);

  useEffect(() => {
    const handleSocketChange = (e) => {
      console.log("[Admin Students] Real-time DB change event received:", e.detail);
      fetchStudents();
    };

    window.addEventListener("GSN_db_change", handleSocketChange);
    return () => {
      window.removeEventListener("GSN_db_change", handleSocketChange);
    };
  }, [search, riskFilter]);

  useEffect(() => {
    fetchDepartments();
    parentAPI.getAll().then((res) => {
      if (res?.success) setParents(res.parents || []);
    }).catch(() => {});
  }, []);

  // Dynamic KPI Aggregations computed in real-time
  const totalCount = students.length;
  const highRiskCount = students.filter((s) => s.riskLevel === "High").length;
  const avgAttendance = totalCount > 0 
    ? Math.round(students.reduce((acc, s) => acc + s.attendance, 0) / totalCount) 
    : 0;
  const avgGrade = totalCount > 0 
    ? Math.round(students.reduce((acc, s) => acc + s.avgGrade, 0) / totalCount) 
    : 0;

  const getGradeLetter = (score) => {
    if (score >= 90) return { letter: "A", color: "text-[color:var(--risk-low)]" };
    if (score >= 80) return { letter: "B", color: "text-[color:var(--risk-low)]" };
    if (score >= 70) return { letter: "C", color: "text-secondary" };
    if (score >= 60) return { letter: "D", color: "text-[color:var(--risk-medium)]" };
    return { letter: "F", color: "text-[color:var(--risk-high)]" };
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.email) {
      toast.error("Please fill in both the name and email fields.");
      return;
    }

    setIsSubmitting(true);
    try {
      // Auto-generate a G.S NYAGATARE registration number if not provided
      const regNo =
        formData.regNo.trim() ||
        `GSN-${new Date().getFullYear()}-${String(students.length + 1).padStart(3, "0")}`;
      const studentId = `stu-${Date.now()}`;

      const data = await studentAPI.create({
        id: studentId,
        name: formData.name,
        email: formData.email,
        department: formData.department,
        attendance: parseFloat(formData.attendance),
        avgGrade: parseFloat(formData.avgGrade),
        level: formData.level,
        regNo,
        parentId: formData.parentId || null,
      });

      if (data.success) {
        toast.success(`${formData.name} registered successfully (Reg No: ${data.student?.regNo || regNo}, ID: ${data.student?.id || studentId})`);
        setIsModalOpen(false);
        setFormData({
          name: "",
          email: "",
          department: departments[0]?.name || "Mathematics & Sciences",
          attendance: 90,
          avgGrade: 75,
          level: "Senior 1",
          regNo: "",
          parentId: "",
        });
        fetchStudents();
      }
    } catch (err) {
      toast.error("Registration failed: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const triggerIntervention = async (studentId, studentName) => {
    try {
      const data = await studentAPI.intervene(studentId);
      if (data.success) {
        toast.success(`Intervention and counselling dispatch scheduled for ${studentName}!`);
        fetchStudents();
      }
    } catch (err) {
      toast.error("Failed to schedule intervention: " + err.message);
    }
  };

  const handleDelete = async (studentId, studentName) => {
    if (!window.confirm(`Are you sure you want to de-register student "${studentName}"?`)) return;
    try {
      const data = await studentAPI.delete(studentId);
      if (data.success) {
        toast.success(data.message);
        fetchStudents();
      }
    } catch (err) {
      toast.error("Deletion failed: " + err.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Student Roster</h1>
          <p className="text-sm text-muted-foreground">Register students, review AI retention risk indices, and initiate student counselling.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={copyEnrollmentLink}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-primary/40 bg-primary/5 px-4 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors cursor-pointer"
            title={ENROLLMENT_LINK}
          >
            <Link className="h-4 w-4" /> Share Enrollment Link
          </button>
          <button
            onClick={downloadPins}
            disabled={isGeneratingPins}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-primary/40 bg-primary/5 px-4 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors cursor-pointer disabled:opacity-50"
            title="Create enrollment PINs for students who do not have one"
          >
            <KeyRound className="h-4 w-4" /> {isGeneratingPins ? "Creating..." : "Enrollment PINs"}
          </button>
          <button
            onClick={() => {
              setFormData({ name: "", email: "", department: departments[0]?.name || "Computer Science", attendance: 0, avgGrade: 0, level: "Year 1", regNo: "" });
              setIsModalOpen(true);
            }}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-transform active:scale-95 cursor-pointer shadow-sm"
          >
            <Plus className="h-4 w-4" /> Register Student
          </button>
        </div>
      </div>

      {/* 📊 PREMIUM KPI SUMMARY BOARDS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Students */}
        <div className="relative overflow-hidden rounded-xl border border-border bg-card p-5 shadow-xs transition-all hover:scale-[1.02]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Registered Roster</span>
            <div className="rounded-lg bg-primary/10 p-2 text-primary">
              <BookOpen className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-3xl font-extrabold tracking-tight text-foreground">{totalCount}</h3>
            <p className="text-xs text-muted-foreground mt-1">Students under AI retention</p>
          </div>
        </div>

        {/* Avg Attendance */}
        <div className="relative overflow-hidden rounded-xl border border-border bg-card p-5 shadow-xs transition-all hover:scale-[1.02]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Avg Attendance</span>
            <div className="rounded-lg bg-[color:var(--risk-low)]/10 p-2 text-[color:var(--risk-low)]">
              <Clock className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-3xl font-extrabold tracking-tight text-foreground">{avgAttendance}%</h3>
            <div className="flex items-center gap-1.5 mt-1 text-xs text-[color:var(--risk-low)] font-medium">
              <span>Stable campus attendance</span>
            </div>
          </div>
        </div>

        {/* Avg Grade */}
        <div className="relative overflow-hidden rounded-xl border border-border bg-card p-5 shadow-xs transition-all hover:scale-[1.02]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Avg Grade Index</span>
            <div className="rounded-lg bg-primary/10 p-2 text-primary">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-3xl font-extrabold tracking-tight text-foreground">{avgGrade}%</h3>
            <p className="text-xs text-muted-foreground mt-1">Academic grade mean</p>
          </div>
        </div>

        {/* High Risk Flags */}
        <div className="relative overflow-hidden rounded-xl border border-border bg-card p-5 shadow-xs transition-all hover:scale-[1.02] bg-linear-to-r hover:border-[color:var(--risk-high)]/40">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">High Risks Detected</span>
            <div className="rounded-lg bg-[color:var(--risk-high)]/10 p-2 text-[color:var(--risk-high)]">
              <ShieldAlert className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-3xl font-extrabold tracking-tight text-[color:var(--risk-high)]">{highRiskCount}</h3>
            <p className="text-xs text-muted-foreground mt-1">Requiring rapid intervention</p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-card p-4 rounded-xl border border-border">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search students by name, reg no, ID, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-4 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
            className="rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">All Risk Levels</option>
            <option value="High">High Risk Flags</option>
            <option value="Medium">Medium Risk Flags</option>
            <option value="Low">Low Risk</option>
          </select>
        </div>
      </div>

      {/* Students Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm relative min-h-[180px]">
        {loading ? (
          <div className="absolute inset-0 flex items-center justify-center bg-card/60 backdrop-blur-xs z-10 transition-opacity">
            <div className="flex flex-col items-center gap-2 text-primary">
              <Loader2 className="h-8 w-8 animate-spin" />
              <span className="text-xs font-semibold tracking-wider">Syncing live roster...</span>
            </div>
          </div>
        ) : null}

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border text-sm">
            <thead className="bg-muted/30">
              <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                <th className="px-5 py-3.5 font-semibold">Student Name</th>
                <th className="px-5 py-3.5 font-semibold">Major / Department</th>
                <th className="px-5 py-3.5 font-semibold text-center">Attendance</th>
                <th className="px-5 py-3.5 font-semibold text-center">Avg Grade</th>
                <th className="px-5 py-3.5 font-semibold text-center">AI Risk Flag</th>
                <th className="px-5 py-3.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {!loading && students.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-5 py-10 text-center text-muted-foreground">
                    No registered students found matching filters.
                  </td>
                </tr>
              ) : (
                students.map((s) => (
                  <tr key={s.id} className="hover:bg-accent/20 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-foreground">{s.name}</div>
                      <div className="text-[11px] text-muted-foreground font-mono">
                        {s.regNo || "GSN-PENDING"} &bull; ID: {s.id}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-foreground">{s.department}</td>
                    <td className="px-5 py-3.5 text-center text-foreground font-semibold">{s.attendance}%</td>
                    <td className="px-5 py-3.5 text-center text-foreground font-bold">{s.avgGrade}%</td>
                    <td className="px-5 py-3.5 text-center">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        s.riskLevel === "High" 
                          ? "bg-[color:var(--risk-high)]/15 text-[color:var(--risk-high)]" 
                          : s.riskLevel === "Medium"
                          ? "bg-[color:var(--risk-medium)]/20 text-[color:var(--risk-medium)]"
                          : "bg-[color:var(--risk-low)]/15 text-[color:var(--risk-low)]"
                      }`}>
                        {s.riskLevel === "High" && <ShieldAlert className="h-3 w-3" />}
                        {s.riskLevel === "Medium" && <AlertTriangle className="h-3 w-3" />}
                        {s.riskLevel} Risk
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => navigate(`/admin/students/${s.id}`)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-card text-muted-foreground hover:text-primary hover:border-primary transition-colors cursor-pointer shadow-xs"
                          title="View Profile Details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        
                        {s.riskLevel !== "Low" ? (
                          <button
                            onClick={() => triggerIntervention(s.id, s.name)}
                            className="inline-flex h-8 items-center justify-center rounded bg-primary px-3 text-xs font-bold text-primary-foreground hover:bg-primary/95 transition-transform active:scale-95 cursor-pointer shadow-sm"
                          >
                            Intervene
                          </button>
                        ) : (
                          <span className="text-xs text-muted-foreground px-3">—</span>
                        )}

                        <button
                          onClick={() => handleDelete(s.id, s.name)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-card text-muted-foreground hover:text-destructive hover:border-destructive transition-colors cursor-pointer shadow-xs"
                          title="De-register Student"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 🚀 MODAL: REGISTER STUDENT */}
      {/* ========================================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setIsModalOpen(false)} />
          <div className="relative w-full max-w-md transform rounded-2xl border border-border bg-card p-6 shadow-2xl transition-all animate-in fade-in zoom-in-95 duration-200">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute right-4 top-4 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent p-1 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-4 flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-primary" />
              <div>
                <h3 className="text-lg font-bold text-foreground">Register New Student</h3>
                <p className="text-xs text-muted-foreground">Add student profile to trigger retention models.</p>
              </div>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Full Name *</label>
                <input
                  type="text"
                  name="name"
                  required
                  placeholder="e.g. David Mugisha"
                  value={formData.name}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Student Email *</label>
                <input
                  type="email"
                  name="email"
                  required
                  placeholder="e.g. david@student.gsnyagatare.rw"
                  value={formData.email}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Department / Course *</label>
                  <select
                    name="department"
                    value={formData.department}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    {departments.length === 0 ? (
                      <option value="Computer Science">Computer Science</option>
                    ) : (
                      departments.map((d) => (
                        <option key={d.id} value={d.name}>{d.name}</option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Academic Year / Level *</label>
                  <select
                    name="level"
                    value={formData.level}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="Senior 1">Senior 1 (S1)</option>
                    <option value="Senior 2">Senior 2 (S2)</option>
                    <option value="Senior 3">Senior 3 (S3)</option>
                    <option value="Senior 4">Senior 4 (S4)</option>
                    <option value="Senior 5">Senior 5 (S5)</option>
                    <option value="Senior 6">Senior 6 (S6)</option>
                    <option value="Primary 4">Primary 4 (P4)</option>
                    <option value="Primary 5">Primary 5 (P5)</option>
                    <option value="Primary 6">Primary 6 (P6)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Registration Number</label>
                  <input
                    type="text"
                    name="regNo"
                    placeholder="e.g. GSN-2026-004"
                    value={formData.regNo}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Link Parent / Guardian</label>
                  <select
                    name="parentId"
                    value={formData.parentId || ""}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="">-- Select Parent --</option>
                    {parents.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.phone})</option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-[10px] text-muted-foreground mt-0.5">Students use their Registration Number for self-enrollment, and linked parents receive SMS early warnings.</p>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-md border border-border bg-card px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer shadow-sm transition-transform active:scale-95 disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Registering...</>
                  ) : (
                    "Save Profile"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

