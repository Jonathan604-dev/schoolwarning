import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Search,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  ArrowRight,
  ArrowLeft,
  User,
  RefreshCw,
  Sparkles,
  Sun,
  Moon,
  ShieldAlert,
  AlertTriangle,
  Calendar,
  Award,
  Phone,
  HeartHandshake,
  GraduationCap,
} from "lucide-react";
import { toast } from "sonner";
import gsnLogo from "@/public/gsnLogo.png";
import { useAuthStore } from "@/stores/authStore";

const API_URL = import.meta.env.VITE_API_URL || "/api";

export default function StudentEnrollment() {
  const darkMode = useAuthStore((s) => s.darkMode);
  const toggleDarkMode = useAuthStore((s) => s.toggleDarkMode);

  const [regNo, setRegNo] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [student, setStudent] = useState(null);
  const [availableModules, setAvailableModules] = useState([]);
  const [selectedModuleIds, setSelectedModuleIds] = useState([]);
  const [successState, setSuccessState] = useState(false);

  const handleVerify = async (e) => {
    e.preventDefault();
    const trimmed = regNo.trim();
    if (!trimmed) {
      toast.error("Please enter a valid Registration Number or Student ID.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/students/verify-enrollment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regNo: trimmed }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Student profile not found.");
      }

      setStudent(data.student);
      setAvailableModules(data.modules || []);
      setSelectedModuleIds(data.enrolledModuleIds || []);
      setSuccessState(false);
      toast.success(`Profile loaded for ${data.student.name}`);
    } catch (err) {
      toast.error(err.message || "Invalid Registration Number or Student ID.");
      setStudent(null);
    } finally {
      setLoading(false);
    }
  };

  const toggleModule = (id) => {
    setSelectedModuleIds((prev) =>
      prev.includes(id) ? prev.filter((mId) => mId !== id) : [...prev, id]
    );
  };

  const selectAllModules = () => {
    setSelectedModuleIds(availableModules.map((m) => m.id));
    toast.info("Selected all available courses.");
  };

  const clearSelections = () => {
    setSelectedModuleIds([]);
  };

  const handleEnrollSubmit = async () => {
    if (!student) return;

    setSubmitting(true);
    try {
      const response = await fetch(`${API_URL}/students/enroll`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: student.id,
          moduleIds: selectedModuleIds,
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to complete enrollment.");
      }

      if (data.student) {
        setStudent(data.student);
      }
      if (Array.isArray(data.enrolledModuleIds)) {
        setSelectedModuleIds(data.enrolledModuleIds);
      }
      setSuccessState(true);
      toast.success("Self-enrollment updated successfully!");
    } catch (err) {
      toast.error(err.message || "Self-enrollment submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setRegNo("");
    setStudent(null);
    setAvailableModules([]);
    setSelectedModuleIds([]);
    setSuccessState(false);
  };

  const getRiskBadgeClass = (level) => {
    if (level === "High") return "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/25";
    if (level === "Medium") return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/25";
    return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/25";
  };

  const getStatusBadgeClass = (status) => {
    const val = String(status || "").toLowerCase();
    if (val === "present") return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400";
    if (val === "absent") return "bg-red-500/15 text-red-600 dark:text-red-400";
    if (val === "late") return "bg-amber-500/15 text-amber-600 dark:text-amber-400";
    return "bg-primary/15 text-primary";
  };

  return (
    <div
      className="min-h-screen bg-background text-foreground flex flex-col"
      style={{
        background: darkMode
          ? "radial-gradient(circle at 85% 15%, oklch(0.24 0.08 152 / 0.25), transparent 50%), radial-gradient(circle at 10% 10%, oklch(0.25 0.09 258 / 0.35), var(--background))"
          : "radial-gradient(circle at 85% 15%, oklch(0.92 0.06 152 / 0.35), transparent 50%), radial-gradient(circle at 10% 10%, oklch(0.92 0.05 252 / 0.45), var(--background))",
      }}
    >
      {/* Top Header */}
      <header className="border-b border-border bg-card/90 backdrop-blur-md sticky top-0 z-30">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 sm:gap-4">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-accent hover:text-primary transition-colors shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
            </Link>

            <Link to="/" className="flex items-center gap-3 group">
              <img
                src={gsnLogo}
                alt="G.S NYAGATARE Logo"
                className="h-10 w-10 rounded-lg bg-white p-0.5 object-contain shadow-sm"
              />
              <div>
                <div className="text-sm sm:text-base font-extrabold text-primary leading-none">
                  G.S NYAGATARE
                </div>
                <div className="text-[11px] font-semibold italic text-secondary mt-0.5">
                  Student Information &amp; Self-Enrollment Portal
                </div>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleDarkMode}
              className="rounded-full p-2 border border-border bg-card hover:bg-accent transition-colors cursor-pointer"
              aria-label="Toggle dark mode"
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-primary" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 sm:px-6 py-8 sm:py-12">
        <div className={`mx-auto ${student ? "max-w-5xl" : "max-w-xl"} transition-all`}>
          {successState && student ? (
            /* Confirmation View */
            <div className="rounded-2xl border border-border bg-card p-6 sm:p-10 shadow-xl text-center space-y-6">
              <div className="mx-auto h-16 w-16 bg-secondary/15 text-secondary rounded-full flex items-center justify-center">
                <CheckCircle2 className="h-9 w-9" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-2xl font-extrabold text-foreground">Self-Enrollment Updated!</h1>
                <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto">
                  Courses updated for <strong className="text-foreground">{student.name}</strong> ({student.regNo} &bull; ID: {student.id}) in <strong className="text-foreground">{student.level}</strong>.
                </p>
              </div>

              <div className="max-w-lg mx-auto rounded-xl border border-border bg-background/70 p-4 text-left space-y-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-primary block">
                  Active Registered Subjects ({selectedModuleIds.length})
                </span>
                {selectedModuleIds.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No subjects currently selected.</p>
                ) : (
                  <div className="divide-y divide-border">
                    {availableModules
                      .filter((m) => selectedModuleIds.includes(m.id))
                      .map((m) => (
                        <div key={m.id} className="py-2 flex justify-between items-center text-xs gap-3">
                          <span className="font-semibold text-foreground">{m.code} — {m.name}</span>
                          <span className="text-[11px] text-muted-foreground shrink-0">{m.teacherName}</span>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSuccessState(false)}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-border bg-card px-5 text-xs font-bold text-foreground hover:bg-accent cursor-pointer"
                >
                  <User className="h-4 w-4 text-primary" /> View Current Student Profile
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary px-6 text-xs font-bold text-primary-foreground hover:bg-primary/90 shadow-md cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" /> Check Another Student
                </button>
              </div>
            </div>
          ) : !student ? (
            /* Step 1: Reg Number / Student ID Lookup */
            <div className="rounded-2xl border border-border bg-card shadow-xl overflow-hidden">
              <div className="bg-primary text-primary-foreground px-6 py-6">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold mb-2">
                  <GraduationCap className="h-3.5 w-3.5" /> Student Academic Lookup
                </div>
                <h1 className="text-xl sm:text-2xl font-extrabold">Check Student Profile &amp; Enroll</h1>
                <p className="text-xs sm:text-sm opacity-90 mt-1">
                  Enter your Registration Number or Student ID to view your current school information, attendance, marks, and enrolled subjects.
                </p>
              </div>

              <div className="p-6 sm:p-8 space-y-6">
                <form onSubmit={handleVerify} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                      Registration Number or Student ID
                    </label>
                    <div className="relative">
                      <Search className="absolute left-3.5 top-3.5 h-4.5 w-4.5 text-muted-foreground" />
                      <input
                        type="text"
                        required
                        placeholder="e.g. GSN-2026-001 or stu-1"
                        value={regNo}
                        onChange={(e) => setRegNo(e.target.value)}
                        className="w-full rounded-xl border border-border bg-background py-3 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-colors"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-6 text-xs sm:text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer transition-all shadow-md"
                  >
                    {loading ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" /> Loading Student Information...
                      </>
                    ) : (
                      <>
                        View Current Information <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>

                <div className="flex gap-2.5 items-start p-3.5 bg-muted/50 rounded-xl border border-border text-xs text-muted-foreground">
                  <AlertCircle className="h-4 w-4 text-secondary shrink-0 mt-0.5" />
                  <span>
                    Every registered learner at G.S NYAGATARE has a Registration Number (such as <strong className="text-foreground font-mono">GSN-2026-001</strong>) and Student ID (such as <strong className="text-foreground font-mono">stu-1</strong>). Contact the Head Teacher or your Class Teacher if you need yours.
                  </span>
                </div>
              </div>
            </div>
          ) : (
            /* Step 2: Full Current Student Information + Self-Enrollment */
            <div className="space-y-6">
              {/* Identity Banner */}
              <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
                <div className="bg-primary text-primary-foreground px-6 py-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="h-14 w-14 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                      <User className="h-7 w-7" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-xl sm:text-2xl font-extrabold">{student.name}</h1>
                        <span className="rounded-full bg-secondary px-3 py-0.5 text-[11px] font-bold text-secondary-foreground font-mono">
                          {student.regNo || "GSN-PENDING"}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm opacity-90 mt-1">
                        ID: <span className="font-mono font-semibold">{student.id}</span> &bull; {student.email}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 px-4 text-xs font-bold transition-colors cursor-pointer self-start md:self-center"
                  >
                    <Search className="h-3.5 w-3.5" /> Look Up Another Student
                  </button>
                </div>

                <div className="px-6 py-3.5 bg-muted/30 border-t border-border flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
                  <span>
                    <strong className="text-muted-foreground">Class Level:</strong>{" "}
                    <span className="font-bold text-foreground">{student.level || "Senior 1"}</span>
                  </span>
                  {student.years && (
                    <span>
                      <strong className="text-muted-foreground">Academic Year:</strong>{" "}
                      <span className="font-bold text-foreground">{student.years}</span>
                    </span>
                  )}
                  {student.dateOfBirth && (
                    <span>
                      <strong className="text-muted-foreground">Date of Birth:</strong>{" "}
                      <span className="font-bold text-foreground">{student.dateOfBirth}</span>
                    </span>
                  )}
                  <span>
                    <strong className="text-muted-foreground">Stream / Department:</strong>{" "}
                    <span className="font-bold text-foreground">{student.department || "General"}</span>
                  </span>
                  <span>
                    <strong className="text-muted-foreground">School:</strong>{" "}
                    <span className="font-bold text-foreground">G.S NYAGATARE ({student.campus || "Nyagatare"})</span>
                  </span>
                  <span>
                    <strong className="text-muted-foreground">Conduct / Discipline:</strong>{" "}
                    <span className="font-bold text-secondary">{student.discipline || "Good"}</span>
                  </span>
                </div>
              </div>

              {/* Current Attendance & Marks KPIs */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
                  <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
                    <span>Attendance Rate</span>
                    <Calendar className="h-4 w-4 text-primary" />
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-foreground">
                    {student.attendance ?? 0}%
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Missed days recorded: <strong className="text-foreground">{student.missedDays ?? 0}</strong>
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
                  <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
                    <span>CAT Score</span>
                    <BookOpen className="h-4 w-4 text-secondary" />
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-foreground">
                    {student.cat ?? 0} <span className="text-xs font-medium text-muted-foreground">/ 40</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">Continuous Assessment Total</p>
                </div>

                <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
                  <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
                    <span>Exam Score</span>
                    <Award className="h-4 w-4 text-primary" />
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-foreground">
                    {student.exam ?? 0} <span className="text-xs font-medium text-muted-foreground">/ 60</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">End-of-Term Examination</p>
                </div>

                <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
                  <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
                    <span>Overall Average &amp; Status</span>
                    {student.riskLevel === "High" ? (
                      <ShieldAlert className="h-4 w-4 text-red-500" />
                    ) : student.riskLevel === "Medium" ? (
                      <AlertTriangle className="h-4 w-4 text-amber-500" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    )}
                  </div>
                  <div className="mt-2 flex items-center gap-2.5">
                    <span className="text-2xl font-extrabold text-foreground">{student.avgGrade ?? 0}%</span>
                    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${getRiskBadgeClass(student.riskLevel)}`}>
                      {student.riskLevel || "Low"} Risk
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">Early warning academic status</p>
                </div>
              </div>

              {/* Guardian Details, Attendance History & School Follow-Ups */}
              <div className="grid gap-6 md:grid-cols-2">
                <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4">
                  <h2 className="text-sm font-extrabold text-foreground flex items-center gap-2">
                    <Phone className="h-4 w-4 text-secondary" /> Parent / Guardian &amp; Advisory Summary
                  </h2>

                  <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-1.5 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Registered Guardian(s):</span>
                      <span className="font-bold text-foreground text-right">{student.parentName || "Not linked yet"}</span>
                    </div>
                    {student.fatherName && (
                      <div className="flex justify-between gap-2">
                        <span className="text-muted-foreground">Father:</span>
                        <span className="font-semibold text-foreground text-right">
                          {student.fatherName}
                          {student.fatherPhone ? ` (${student.fatherPhone})` : ""}
                          {student.fatherEmail ? ` • ${student.fatherEmail}` : ""}
                        </span>
                      </div>
                    )}
                    {student.motherName && (
                      <div className="flex justify-between gap-2">
                        <span className="text-muted-foreground">Mother:</span>
                        <span className="font-semibold text-foreground text-right">
                          {student.motherName}
                          {student.motherPhone ? ` (${student.motherPhone})` : ""}
                          {student.motherEmail ? ` • ${student.motherEmail}` : ""}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">SMS Contact Number:</span>
                      <span className="font-mono font-semibold text-foreground">{student.parentPhone || "N/A"}</span>
                    </div>
                    {student.parentEmail && (
                      <div className="flex justify-between gap-2">
                        <span className="text-muted-foreground">Parent Email:</span>
                        <span className="font-semibold text-foreground">{student.parentEmail}</span>
                      </div>
                    )}
                    {(student.district || student.sector || student.cell || student.village) && (
                      <div className="flex justify-between gap-2 pt-1 border-t border-border/50">
                        <span className="text-muted-foreground">Home Address:</span>
                        <span className="font-semibold text-foreground text-right">
                          {[student.village, student.cell, student.sector, student.district].filter(Boolean).join(", ")}
                        </span>
                      </div>
                    )}
                  </div>

                  {student.aiDescription && (
                    <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-xs space-y-1.5">
                      <span className="font-bold text-primary block">Current Early Warning Summary</span>
                      <p className="text-muted-foreground leading-relaxed">{student.aiDescription}</p>
                    </div>
                  )}

                  {Array.isArray(student.enrolledModules) && student.enrolledModules.length > 0 && (
                    <div className="space-y-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block">
                        Currently Enrolled Subjects ({student.enrolledModules.length})
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {student.enrolledModules.map((mod) => (
                          <span
                            key={mod.id}
                            className="inline-flex items-center gap-1.5 rounded-full bg-secondary/10 border border-secondary/25 px-3 py-1 text-[11px] font-semibold text-secondary"
                          >
                            <CheckCircle2 className="h-3 w-3" /> {mod.code} — {mod.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4">
                  <h2 className="text-sm font-extrabold text-foreground flex items-center gap-2">
                    <HeartHandshake className="h-4 w-4 text-primary" /> Recent Attendance &amp; Interventions
                  </h2>

                  {Array.isArray(student.recentAttendance) && student.recentAttendance.length > 0 ? (
                    <div className="space-y-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block">
                        Recent Roll Call History
                      </span>
                      <div className="space-y-1.5">
                        {student.recentAttendance.map((att) => (
                          <div
                            key={att.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-semibold text-foreground">{att.moduleCode || att.moduleName}</span>
                              <span className="text-[11px] text-muted-foreground ml-2">{att.date}</span>
                            </div>
                            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${getStatusBadgeClass(att.status)}`}>
                              {att.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">No individual roll-call session entries logged yet.</p>
                  )}

                  {Array.isArray(student.interventions) && student.interventions.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-border">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block">
                        Recent School Follow-Ups ({student.interventions.length})
                      </span>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                        {student.interventions.map((item) => (
                          <div key={item.id} className="rounded-lg border border-border bg-background/60 p-2.5 text-xs space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-foreground">{item.type}</span>
                              <span className="text-[10px] font-semibold text-secondary">{item.status}</span>
                            </div>
                            <p className="text-[11px] text-muted-foreground">{item.note}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Subject Self-Enrollment Section */}
              <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h2 className="text-base font-extrabold text-foreground">Subject / Course Self-Enrollment</h2>
                    <p className="text-xs text-muted-foreground">
                      Select or update the active subjects {student.name} is attending this term.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <button type="button" onClick={selectAllModules} className="font-semibold text-primary hover:underline cursor-pointer">
                      Select All
                    </button>
                    <span className="text-border">|</span>
                    <button type="button" onClick={clearSelections} className="font-semibold text-muted-foreground hover:underline cursor-pointer">
                      Clear All
                    </button>
                  </div>
                </div>

                {availableModules.length === 0 ? (
                  <div className="p-8 text-center rounded-xl border border-dashed border-border text-muted-foreground text-xs">
                    No active subjects available in the school timetable yet.
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {availableModules.map((m) => {
                      const isChecked = selectedModuleIds.includes(m.id);
                      return (
                        <div
                          key={m.id}
                          onClick={() => toggleModule(m.id)}
                          className={`p-4 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                            isChecked
                              ? "bg-primary/5 border-primary/50 shadow-xs"
                              : "bg-background/60 border-border hover:border-primary/30"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <div
                              className={`mt-0.5 h-4 w-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                isChecked
                                  ? "bg-primary border-primary text-primary-foreground"
                                  : "border-muted-foreground/40 bg-card"
                              }`}
                            >
                              {isChecked && <CheckCircle2 className="h-3.5 w-3.5" />}
                            </div>
                            <div>
                              <span className="text-xs font-bold text-foreground block">
                                {m.code} — {m.name}
                              </span>
                              <span className="text-[11px] text-muted-foreground block">
                                {m.department} &bull; {m.level}
                              </span>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="text-[10px] text-muted-foreground block">Teacher</span>
                            <span className="text-[11px] font-bold text-foreground block">{m.teacherName}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t border-border">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex h-10 items-center justify-center text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Go Back to Search
                  </button>

                  <button
                    type="button"
                    onClick={handleEnrollSubmit}
                    disabled={submitting}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary px-6 text-xs font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer transition-all shadow-md"
                  >
                    {submitting ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    Save Subject Enrollment ({selectedModuleIds.length} Selected)
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
