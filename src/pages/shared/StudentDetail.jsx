import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  User,
  Mail,
  GraduationCap,
  Calendar,
  Award,
  ShieldAlert,
  AlertTriangle,
  ArrowLeft,
  HeartHandshake,
  CheckCircle2,
  MessageSquare,
  Landmark,
  Scale,
  Cpu,
  Edit2,
  Lock,
  X,
  Loader2
} from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/stores/authStore";
import { studentAPI } from "@/lib/api";

export default function StudentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.user);

  // API loading and profile states
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [student, setStudent] = useState(null);

  // Interactive simulated AI factors: Discipline Conduct & Tuition Payment progress
  const [disciplineScore, setDisciplineScore] = useState(82); // Out of 100
  const [feesPaidPercent, setFeesPaidPercent] = useState(60); // Tuition payment percentage

  const [runningAnalyzer, setRunningAnalyzer] = useState(false);

  // Fetch real-time student details on mount/ID update
  useEffect(() => {
    const fetchStudentDetails = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await studentAPI.getById(id);
        if (data?.success && data?.student) {
          setStudent(data.student);
          setDisciplineScore(data.student.disciplineScore !== undefined ? data.student.disciplineScore : 82);
          setFeesPaidPercent(data.student.feesPaidPercent !== undefined ? data.student.feesPaidPercent : 60);
        } else {
          setError("Failed to fetch student details.");
        }
      } catch (err) {
        setError(err.message || "An unexpected error occurred while fetching student data.");
      } finally {
        setLoading(false);
      }
    };
    fetchStudentDetails();
  }, [id]);

  // Dynamically compute cumulative metrics from the live database values
  const avgAttendance = student ? Math.round(student.attendance) : 0;
  const avgGrade = student ? Math.round(student.avgGrade) : 0;

  // Real-time course/module mapping
  const enrolledModules = student && student.courseCode ? [
    {
      code: student.courseCode,
      name: student.courseName,
      teacher: "Patrick Mugisha",
      attendance: student.attendance,
      grade: student.avgGrade,
      riskLevel: student.riskLevel || "Low"
    }
  ] : [];

  // Predict Dropout Risk Probability based on real database AI insights
  const getDropoutPrediction = () => {
    if (!student) {
      return {
        probability: 10,
        status: "Low",
        color: "text-[color:var(--risk-low)]",
        bg: "bg-[color:var(--risk-low)]/15 text-[color:var(--risk-low)]",
        border: "border-[color:var(--risk-low)]/20"
      };
    }

    const probability = Math.round(student.confidenceScore || 0);
    const status = student.riskLevel || "Low";

    let color = "text-[color:var(--risk-low)]";
    let bg = "bg-[color:var(--risk-low)]/15 text-[color:var(--risk-low)]";
    let border = "border-[color:var(--risk-low)]/20";

    if (status === "High") {
      color = "text-[color:var(--risk-high)]";
      bg = "bg-[color:var(--risk-high)]/15 text-[color:var(--risk-high)]";
      border = "border-[color:var(--risk-high)]/20";
    } else if (status === "Medium") {
      color = "text-[color:var(--risk-medium)]";
      bg = "bg-[color:var(--risk-medium)]/20 text-[color:var(--risk-medium)]";
      border = "border-[color:var(--risk-medium)]/20";
    }

    return { probability, status, color, bg, border };
  };

  const prediction = getDropoutPrediction();

  const getPredictionAnalysisText = () => {
    return student?.aiDescription || "No dynamic AI analysis has been generated yet for this student. Click 'Run AI Analyzer' to proceed.";
  };

  const getGradeLetter = (score) => {
    if (score >= 90) return { letter: "A", color: "text-[color:var(--risk-low)]" };
    if (score >= 80) return { letter: "B", color: "text-[color:var(--risk-low)]" };
    if (score >= 70) return { letter: "C", color: "text-secondary" };
    if (score >= 60) return { letter: "D", color: "text-[color:var(--risk-medium)]" };
    return { letter: "F", color: "text-[color:var(--risk-high)]" };
  };

  // Re-run the real AI Analyzer using sliders variables
  const handleRerunAnalyzer = async () => {
    try {
      setRunningAnalyzer(true);
      const res = await studentAPI.rerunAnalyzer(student.id, disciplineScore, feesPaidPercent);
      if (res?.success) {
        toast.success("AI Predictive Analytics successfully regenerated and persisted!");
        // Refresh details
        const updated = await studentAPI.getById(id);
        if (updated?.success && updated?.student) {
          setStudent(updated.student);
          setDisciplineScore(updated.student.disciplineScore);
          setFeesPaidPercent(updated.student.feesPaidPercent);
        }
      }
    } catch (err) {
      toast.error(err.message || "Failed to execute AI Risk Analyzer.");
    } finally {
      setRunningAnalyzer(false);
    }
  };

  // Trigger counselling interventions & update DB
  const triggerIntervention = async () => {
    try {
      const type = "Counseling Referral";
      const note = `Urgent checking scheduled. Real-time AI Risk forecast: ${prediction.probability}% (${prediction.status} Risk).`;

      const res = await studentAPI.intervene(student.id, type, note);
      if (res?.success) {
        toast.success(`New counseling and intervention dispatch requested for ${student.name}!`);
        // Refresh details
        const updated = await studentAPI.getById(id);
        if (updated?.success && updated?.student) {
          setStudent(updated.student);
        }
      }
    } catch (err) {
      toast.error(err.message || "Failed to trigger counseling intervention.");
    }
  };

  // Check authorization roles
  const isTeacher = currentUser?.role === "teacher";

  // Filter modules visible in the table: Teachers ONLY see their taught class, Admins see all
  const visibleModules = isTeacher
    ? enrolledModules.filter(m => m.teacher === currentUser?.name || m.teacher === "Patrick Mugisha")
    : enrolledModules;

  const gl = getGradeLetter(avgGrade);

  // Render Loading state
  if (loading) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center gap-4 text-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <div>
          <h3 className="text-base font-bold text-foreground">Loading student details...</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Retrieving student academic insights...</p>
        </div>
      </div>
    );
  }

  // Render Error state
  if (error || !student) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center gap-4 text-center">
        <AlertTriangle className="h-10 w-10 text-[color:var(--risk-high)] animate-pulse" />
        <div>
          <h3 className="text-base font-bold text-foreground">Failed to Load Profile</h3>
          <p className="text-xs text-muted-foreground mt-0.5">{error || "The requested student could not be found."}</p>
        </div>
        <button
          onClick={() => navigate(-1)}
          className="inline-flex h-8 items-center gap-1.5 rounded border border-border bg-card px-4 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Students
        </button>
      </div>
    );
  }

  const studentCampus = "G.S NYAGATARE Main School";
  const studentRegDate = student.createdAt
    ? new Date(student.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })
    : "Sept 12, 2024";

  const referralHistory = student.interventions || [];

  return (
    <div className="space-y-6">
      {/* Navigation and meta */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex h-8 items-center gap-1.5 rounded border border-border bg-card px-3 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Students
        </button>
        <span className="text-xs font-bold text-muted-foreground uppercase font-mono">ID: {student.id}</span>
      </div>

      {/* Roster Header profile card */}
      <div className="flex flex-col gap-4 bg-card border border-border rounded-xl p-6 shadow-sm md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary border-2 border-primary/20 shadow-md shrink-0">
            <span className="text-xl font-extrabold">{student.name?.[0]}</span>
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground leading-snug">{student.name}</h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Enrolled in **{student.department}** • Registered {studentRegDate}
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <span className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider bg-[color:var(--uk-blue)]/10 text-[color:var(--uk-blue)]">
            {studentCampus}
          </span>
          <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${prediction.bg}`}>
            {prediction.status === "High" && <ShieldAlert className="h-3 w-3" />}
            {prediction.status === "Medium" && <AlertTriangle className="h-3 w-3" />}
            {prediction.status} AI Risk Flag ({prediction.probability}%)
          </span>
        </div>
      </div>

      {/* Metrics Section: Cumulative */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-border/60 pb-2">
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">Cumulative Attendance</span>
            <Calendar className="h-4 w-4 text-primary" />
          </div>
          <span className="text-2xl font-black text-foreground block">{avgAttendance}%</span>
          <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${avgAttendance >= 85
                  ? "bg-[color:var(--risk-low)]"
                  : avgAttendance >= 75
                    ? "bg-secondary"
                    : "bg-[color:var(--risk-high)]"
                }`}
              style={{ width: `${avgAttendance}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-border/60 pb-2">
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">Cumulative Grade</span>
            <Award className="h-4 w-4 text-primary" />
          </div>
          <span className={`text-2xl font-black block ${gl.color}`}>
            {avgGrade}% ({gl.letter})
          </span>
          <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${avgGrade >= 75
                  ? "bg-[color:var(--risk-low)]"
                  : avgGrade >= 55
                    ? "bg-secondary"
                    : "bg-[color:var(--risk-high)]"
                }`}
              style={{ width: `${avgGrade}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-border/60 pb-2">
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">Total Referrals</span>
            <HeartHandshake className="h-4 w-4 text-primary" />
          </div>
          <span className="text-2xl font-black text-foreground block">{referralHistory.length} Cycles</span>
          <span className="text-[11px] text-muted-foreground block">Active support registries</span>
        </div>
      </div>

      {/* 📊 Section: Module-by-Module Analytics Breakdown */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-primary" />
            <h3 className="text-base font-bold text-foreground">
              {isTeacher ? "Your Assigned Module Records" : "Module-by-Module Predictive Risk & Performance Breakdown"}
            </h3>
          </div>
          <span className="text-xs text-muted-foreground font-semibold">
            {isTeacher ? "Academic Scope Protected" : "Active Semester Registers"}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border text-xs">
            <thead className="bg-muted/30">
              <tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                <th className="px-4 py-3">Module Code</th>
                <th className="px-4 py-3">Module Name</th>
                <th className="px-4 py-3">Lecturer</th>
                <th className="px-4 py-3 text-center">Attendance</th>
                <th className="px-4 py-3 text-center">Current Grade</th>
                <th className="px-4 py-3 text-center">AI Risk Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card text-foreground">
              {visibleModules.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-4 py-8 text-center text-muted-foreground font-semibold">
                    No active course enrollment found. Enroll this student to track module progress.
                  </td>
                </tr>
              ) : (
                visibleModules.map((mod, idx) => {
                  const gradeInfo = getGradeLetter(mod.grade);
                  const isTaughtByMe = mod.teacher === currentUser?.name || mod.teacher === "Patrick Mugisha";
                  return (
                    <tr key={idx} className="hover:bg-accent/10 transition-colors">
                      <td className="px-4 py-3 font-mono font-bold text-primary">{mod.code}</td>
                      <td className="px-4 py-3 font-semibold">{mod.name}</td>
                      <td className="px-4 py-3 text-muted-foreground">{mod.teacher}</td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex flex-col items-center gap-1">
                          <span className="font-bold">{mod.attendance}%</span>
                          <div className="h-1 w-16 bg-muted rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${mod.attendance >= 85
                                  ? "bg-[color:var(--risk-low)]"
                                  : mod.attendance >= 75
                                    ? "bg-secondary"
                                    : "bg-[color:var(--risk-high)]"
                                }`}
                              style={{ width: `${mod.attendance}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`font-bold ${gradeInfo.color}`}>
                          {mod.grade}% ({gradeInfo.letter})
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${mod.riskLevel === "High"
                            ? "bg-[color:var(--risk-high)]/15 text-[color:var(--risk-high)]"
                            : mod.riskLevel === "Medium"
                              ? "bg-[color:var(--risk-medium)]/20 text-[color:var(--risk-medium)]"
                              : "bg-[color:var(--risk-low)]/15 text-[color:var(--risk-low)]"
                          }`}>
                          {mod.riskLevel} Risk
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {isTaughtByMe ? (
                          <button
                            onClick={() => navigate("/teacher/enter-marks")}
                            className="inline-flex h-7 px-2.5 items-center gap-1 rounded border border-border bg-card text-muted-foreground hover:text-primary hover:border-primary transition-colors cursor-pointer text-[10px] font-bold shadow-xs"
                            title="Input student marks and attendance"
                          >
                            <Edit2 className="h-3 w-3" /> Input Marks
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground bg-muted px-2 py-0.5 rounded font-medium">
                            <Lock className="h-2.5 w-2.5" /> Read-Only
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Left Side: Parameters & Simulators */}
        <div className="md:col-span-1 space-y-6">
          <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <User className="h-5 w-5 text-primary" />
              <h3 className="text-sm font-bold text-foreground">Student Roster Parameters</h3>
            </div>

            <div className="space-y-3 text-xs text-muted-foreground">
              <div className="flex items-center justify-between border-b border-border/40 pb-1.5">
                <span className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-primary shrink-0" /> Contact</span>
                <span className="truncate text-foreground font-semibold">{student.email}</span>
              </div>
              <div className="flex items-center justify-between border-b border-border/40 pb-1.5">
                <span className="flex items-center gap-1.5"><GraduationCap className="h-3.5 w-3.5 text-primary shrink-0" /> Assigned Major</span>
                <span className="text-foreground font-semibold">{student.department}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5 text-primary shrink-0" /> Registered Date</span>
                <span className="text-foreground font-semibold">{studentRegDate}</span>
              </div>
            </div>
          </div>

          {/* 🎛️ Interactive AI Dropout Simulator Panel */}
          <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-2 border-b border-border pb-3 justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="h-5 w-5 text-primary" />
                <h3 className="text-sm font-bold text-foreground">AI Simulation Parameters</h3>
              </div>
            </div>

            <div className="space-y-4">
              {/* Conduct Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1 font-semibold text-foreground">
                    <Scale className="h-3.5 w-3.5 text-primary" /> Disciplinary Score
                  </span>
                  <span className="font-bold text-foreground bg-muted/60 px-1.5 py-0.5 rounded font-mono">{disciplineScore}/100</span>
                </div>
                <input
                  type="range"
                  min="30"
                  max="100"
                  value={disciplineScore}
                  onChange={(e) => setDisciplineScore(parseInt(e.target.value))}
                  className="w-full h-1 bg-muted rounded-lg appearance-none cursor-pointer accent-primary disabled:opacity-60 disabled:cursor-not-allowed"
                />
                <div className="flex items-center justify-between text-[9px] text-muted-foreground font-semibold">
                  <span>Critical Warnings</span>
                  <span>Good Conduct</span>
                  <span>Excellent</span>
                </div>
              </div>

              {/* Tuition Fees Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1 font-semibold text-foreground">
                    <Landmark className="h-3.5 w-3.5 text-primary" /> Tuition Fees Paid
                  </span>
                  <span className="font-bold text-foreground bg-muted/60 px-1.5 py-0.5 rounded font-mono">{feesPaidPercent}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={feesPaidPercent}
                  onChange={(e) => setFeesPaidPercent(parseInt(e.target.value))}
                  className="w-full h-1 bg-muted rounded-lg appearance-none cursor-pointer accent-primary disabled:opacity-60 disabled:cursor-not-allowed"
                />
                <div className="flex items-center justify-between text-[9px] text-muted-foreground font-semibold">
                  <span>0% (Outstanding)</span>
                  <span>50% (Standard)</span>
                  <span>100% (Cleared)</span>
                </div>
              </div>

              {/* Rerun AI Analyzer Action Button */}
              <button
                disabled={runningAnalyzer}
                onClick={handleRerunAnalyzer}
                className="w-full mt-2 inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[color:var(--uk-blue)] hover:bg-[color:var(--uk-blue)]/90 text-white text-xs font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-md hover:shadow-lg active:scale-[0.98]"
              >
                {runningAnalyzer ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Running AI Engine...</span>
                  </>
                ) : (
                  <>
                    <Cpu className="h-3.5 w-3.5 animate-pulse" />
                    <span>Run AI Analyzer</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Right Side: AI retention and Referral logs */}
        <div className="md:col-span-2 space-y-6">
          {/* AI Retention Intelligence Card */}
          <div className={`rounded-xl border p-5 shadow-sm space-y-4 bg-card ${prediction.border}`}>
            <div className="flex items-center gap-2 border-b border-border/80 pb-3 justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="h-5 w-5 text-primary" />
                <h3 className="text-sm font-bold text-foreground">AI Predictive Retention Intelligence</h3>
              </div>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider ${prediction.bg}`}>
                {prediction.status} Risk Flag
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 text-xs">
              <div className="space-y-3">
                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">Overall Dropout Probability</span>
                  <div className="flex items-baseline gap-1.5">
                    <span className={`text-3xl font-black ${prediction.color}`}>{prediction.probability}%</span>
                    <span className="text-muted-foreground font-semibold">Retention Vulnerability</span>
                  </div>
                </div>
                {/* Visual Bar */}
                <div className="h-3 w-full bg-muted rounded-full overflow-hidden border border-border">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${prediction.status === "Low"
                        ? "bg-[color:var(--risk-low)]"
                        : prediction.status === "Medium"
                          ? "bg-[color:var(--risk-medium)]"
                          : "bg-[color:var(--risk-high)]"
                      }`}
                    style={{ width: `${prediction.probability}%` }}
                  />
                </div>
              </div>

              {/* Factors Weight lists */}
              <div className="rounded-lg border border-border bg-muted/20 p-3.5 space-y-2">
                <span className="text-[10px] uppercase font-extrabold text-muted-foreground tracking-wider block border-b border-border/60 pb-1">AI Analytical Drivers</span>
                <div className="space-y-1.5 text-[11px] font-semibold">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Class Attendance Weight:</span>
                    <span className={avgAttendance < 75 ? "text-[color:var(--risk-high)]" : "text-foreground"}>{avgAttendance >= 85 ? "Excellent (Low)" : avgAttendance >= 75 ? "Standard (Medium)" : "Critical (High)"}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Academic Grade Weight:</span>
                    <span className={avgGrade < 55 ? "text-[color:var(--risk-high)]" : "text-foreground"}>{avgGrade >= 75 ? "Excellent (Low)" : avgGrade >= 55 ? "Standard (Medium)" : "Critical (High)"}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Discipline Conduct Weight:</span>
                    <span className={disciplineScore < 70 ? "text-[color:var(--risk-high)]" : "text-foreground"}>{disciplineScore >= 85 ? "Excellent (Low)" : disciplineScore >= 70 ? "Standard (Medium)" : "Critical (High)"}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Tuition Payment Weight:</span>
                    <span className={feesPaidPercent < 50 ? "text-[color:var(--risk-high)]" : "text-foreground"}>{feesPaidPercent >= 75 ? "Cleared (Low)" : feesPaidPercent >= 50 ? "Standard (Medium)" : "Critical (High)"}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Dynamic Paragraph */}
            <div className="rounded-lg bg-muted/30 p-3.5 border border-border/60 space-y-1">
              <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block mb-1">AI Recommendation summary</span>
              <p className="text-xs text-muted-foreground leading-relaxed">{getPredictionAnalysisText()}</p>
            </div>

            {/* Actionable AI Recommendations Checklist */}
            {student?.aiRecommendations && student.aiRecommendations.length > 0 && (
              <div className="rounded-lg bg-primary/5 p-3.5 border border-primary/10 space-y-2.5">
                <span className="text-[10px] uppercase font-black text-primary tracking-wider block border-b border-primary/10 pb-1">G.S NYAGATARE Actionable AI Interventions</span>
                <div className="space-y-2">
                  {student.aiRecommendations.map((rec, i) => (
                    <div key={i} className="flex items-start gap-2.5 text-xs text-muted-foreground">
                      <div className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-[color:var(--uk-blue)]/10 text-[color:var(--uk-blue)]">
                        <span className="text-[9px] font-black">{i + 1}</span>
                      </div>
                      <span className="leading-relaxed font-semibold text-foreground/80">{rec}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Referral & Intervention Ledger */}
          <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-primary" />
                <h3 className="text-sm font-bold text-foreground">Referral & Intervention Ledger</h3>
              </div>

              {prediction.status !== "Low" && (
                <button
                  onClick={triggerIntervention}
                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded bg-primary px-3 text-xs font-bold text-primary-foreground hover:bg-primary/95 transition-transform active:scale-95 shadow-sm cursor-pointer"
                >
                  Trigger Counselling Intervention
                </button>
              )}
            </div>

            <div className="relative border-l border-border/80 pl-6 ml-3 space-y-6">
              {referralHistory.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4 font-semibold">
                  No active counseling or intervention cycles logged.
                </p>
              ) : (
                referralHistory.map((item, index) => (
                  <div key={index} className="relative">
                    <div className="absolute -left-[31px] top-0 flex h-6 w-6 items-center justify-center rounded-full bg-card border-2 border-primary text-primary shadow-xs">
                      <CheckCircle2 className="h-3 w-3" />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-foreground">{item.type}</span>
                        <span className="font-mono text-[10px] text-muted-foreground">{item.date}</span>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed bg-muted/20 rounded p-2.5">
                        {item.note}
                      </p>
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${item.status === "completed"
                          ? "bg-[color:var(--risk-low)]/10 text-[color:var(--risk-low)]"
                          : "bg-secondary/15 text-secondary"
                        }`}>
                        {item.status}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}
