import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import AllowedLink from "@/components/shared/AllowedLink";
import {
  User,
  Mail,
  Phone,
  MapPin,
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
  Loader2,
  Wifi,
  WifiOff,
  ClipboardCheck,
  Users,
  Download,
  X,
  Save,
  BellRing,
} from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/stores/authStore";
import { studentAPI } from "@/lib/api";
import { socket } from "@/lib/socket";
import TermHistory from "@/components/shared/TermHistory";

const CACHE_TTL_MS = 60_000;

function getCacheKey(uid, id) {
  return `GSN_student_detail_${uid || "anon"}_${id}`;
}

function readCachedStudent(uid, id) {
  try {
    const raw = sessionStorage.getItem(getCacheKey(uid, id));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Date.now() - parsed.ts > CACHE_TTL_MS) return null;
    return parsed.data || null;
  } catch {
    return null;
  }
}

function writeCachedStudent(uid, id, data) {
  try {
    sessionStorage.setItem(getCacheKey(uid, id), JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // Ignore storage quota errors
  }
}

function csvCell(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function StudentDetailSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Loading student details">
      <div className="flex items-center justify-between">
        <div className="h-8 w-36 rounded bg-muted" />
        <div className="h-7 w-44 rounded bg-muted" />
      </div>
      <div className="h-28 rounded-xl border border-border bg-card p-6 flex items-center gap-4">
        <div className="h-16 w-16 rounded-full bg-muted shrink-0" />
        <div className="space-y-2 flex-1">
          <div className="h-6 w-56 rounded bg-muted" />
          <div className="h-4 w-72 rounded bg-muted" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-xl border border-border bg-card p-5 space-y-3">
            <div className="h-3 w-28 rounded bg-muted" />
            <div className="h-7 w-20 rounded bg-muted" />
            <div className="h-2 w-full rounded bg-muted" />
          </div>
        ))}
      </div>
      <div className="h-48 rounded-xl border border-border bg-card p-5" />
      <div className="grid gap-6 md:grid-cols-3">
        <div className="h-80 rounded-xl border border-border bg-card p-5" />
        <div className="md:col-span-2 h-80 rounded-xl border border-border bg-card p-5" />
      </div>
    </div>
  );
}

/** Contacts that belong to neither the father nor the mother, such as a guardian. */
const guardianContacts = (s) => {
  const rest = (combined, own, splitter) =>
    String(combined || "").split(splitter).map((v) => v.trim())
      .filter((v) => v && !own.some((o) => String(o || "").trim().toLowerCase() === v.toLowerCase()));
  return {
    guardianPhone: rest(s.parentPhone, [s.fatherPhone, s.motherPhone], /[/,;]/).join(" / "),
    guardianEmail: rest(s.parentEmail, [s.fatherEmail, s.motherEmail], /[,;]/).join(", "),
  };
};

export default function StudentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.user);
  const uid = currentUser?.id || currentUser?.email || "anon";
  const isTeacher = currentUser?.role === "teacher";

  const [student, setStudent] = useState(() => readCachedStudent(uid, id));
  const [loading, setLoading] = useState(() => !readCachedStudent(uid, id));
  const [error, setError] = useState(null);
  const [socketConnected, setSocketConnected] = useState(() => Boolean(socket.connected));

  // Conduct and fees stay null until someone records them.
  const [disciplineScore, setDisciplineScore] = useState(() => {
    const cached = readCachedStudent(uid, id);
    return cached?.disciplineScore ?? null;
  });
  const [feesPaidPercent, setFeesPaidPercent] = useState(() => {
    const cached = readCachedStudent(uid, id);
    return cached?.feesPaidPercent ?? null;
  });

  const [runningAnalyzer, setRunningAnalyzer] = useState(false);
  const [triggeringIntervention, setTriggeringIntervention] = useState(false);
  const [reviewingWarning, setReviewingWarning] = useState(false);
  const [showInterventionForm, setShowInterventionForm] = useState(false);
  const [interventionType, setInterventionType] = useState("Counseling Referral");
  const [interventionNote, setInterventionNote] = useState("");
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [editForm, setEditForm] = useState({
    guardianPhone: "",
    guardianEmail: "",
    name: "",
    email: "",
    gender: "",
    dateOfBirth: "",
    fatherName: "",
    fatherPhone: "",
    fatherEmail: "",
    motherName: "",
    motherPhone: "",
    motherEmail: "",
    district: "",
    sector: "",
    cell: "",
    village: "",
  });

  const loadStudent = useCallback(
    async ({ silent = false, force = false } = {}) => {
      if (!id) return;
      if (!force) {
        const cached = readCachedStudent(uid, id);
        if (cached) {
          setStudent(cached);
          setLoading(false);
        }
      }
      if (!silent && !student) {
        setLoading(true);
      }
      if (!silent) setError(null);

      try {
        const data = await studentAPI.getById(id);
        if (data?.success && data?.student) {
          setStudent(data.student);
          writeCachedStudent(uid, id, data.student);
          setDisciplineScore(data.student.disciplineScore ?? null);
          setFeesPaidPercent(data.student.feesPaidPercent ?? null);
        } else {
          setError("Failed to fetch student details.");
        }
      } catch (err) {
        if (!silent) {
          setError(err.message || "An unexpected error occurred while fetching student data.");
        }
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, uid]
  );

  useEffect(() => {
    loadStudent();
  }, [loadStudent]);

  useEffect(() => {
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    const onDbChange = () => {
      loadStudent({ silent: true, force: true });
    };
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    window.addEventListener("GSN_db_change", onDbChange);
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      window.removeEventListener("GSN_db_change", onDbChange);
    };
  }, [loadStudent]);

  const attendanceRecorded = student ? student.attendanceRecorded !== false : false;
  const marksRecorded = student ? student.marksRecorded !== false : false;
  const avgAttendance = student ? Math.round(Number(student.attendance || 0)) : 0;
  const avgGrade = student ? Math.round(Number(student.avgGrade || 0)) : 0;
  const hasStoredDiscipline = typeof student?.disciplineScore === "number";
  const hasStoredFees = typeof student?.feesPaidPercent === "number";

  const enrolledModules =
    student?.enrolledModules?.length > 0
      ? student.enrolledModules.map((m) => ({
          moduleId: m.id,
          code: m.code,
          name: m.name,
          teacherId: m.teacherId,
          teacher: m.teacherName || "Unassigned",
          maxCat: Number(m.maxCat || 40),
          maxExam: Number(m.maxExam || 60),
          attendance: Number(m.attendance ?? student.attendance ?? 0),
          attendanceRecorded: m.attendanceRecorded !== false && attendanceRecorded,
          grade: Number(m.avgGrade ?? student.avgGrade ?? 0),
          marksRecorded: m.marksRecorded !== false && marksRecorded,
          riskLevel: m.riskLevel || student.riskLevel || "Low",
        }))
      : student && student.courseCode
        ? [
            {
              moduleId: student.moduleId,
              code: student.courseCode,
              name: student.courseName,
              teacherId: student.teacherId,
              teacher: student.teacherName || "Unassigned",
              maxCat: Number(student.maxCat || 40),
              maxExam: Number(student.maxExam || 60),
              attendance: Number(student.attendance || 0),
              attendanceRecorded,
              grade: Number(student.avgGrade || 0),
              marksRecorded,
              riskLevel: student.riskLevel || "Low",
            },
          ]
        : [];

  const getDropoutPrediction = () => {
    if (!student) {
      return {
        probability: 0,
        status: "Low",
        color: "text-[color:var(--risk-low)]",
        bg: "bg-[color:var(--risk-low)]/15 text-[color:var(--risk-low)]",
        border: "border-[color:var(--risk-low)]/20",
      };
    }

    const probability = Math.round(Number(student.confidenceScore || 0));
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
    return (
      student?.aiDescription ||
      "No dynamic AI analysis has been generated yet for this student. Click 'Save and check risk' to create it."
    );
  };

  const getGradeLetter = (score) => {
    if (score >= 90) return { letter: "A", color: "text-[color:var(--risk-low)]" };
    if (score >= 80) return { letter: "B", color: "text-[color:var(--risk-low)]" };
    if (score >= 70) return { letter: "C", color: "text-secondary" };
    if (score >= 60) return { letter: "D", color: "text-[color:var(--risk-medium)]" };
    return { letter: "F", color: "text-[color:var(--risk-high)]" };
  };

  const handleRerunAnalyzer = async () => {
    if (!student?.id) return;
    try {
      setRunningAnalyzer(true);
      const res = await studentAPI.rerunAnalyzer(student.id, disciplineScore, feesPaidPercent);
      if (res?.success) {
        toast.success("Saved, and the risk was checked again.");
        await loadStudent({ silent: true, force: true });
      }
    } catch (err) {
      toast.error(err.message || "Could not save.");
    } finally {
      setRunningAnalyzer(false);
    }
  };

  const triggerIntervention = async () => {
    if (!student?.id) return;
    try {
      setTriggeringIntervention(true);
      const type = interventionType || "Counseling Referral";
      const note =
        interventionNote.trim() ||
        `Follow-up scheduled for ${student.name}. Current AI Risk forecast: ${prediction.probability}% (${prediction.status} Risk).`;

      const res = await studentAPI.intervene(student.id, type, note);
      if (res?.success) {
        toast.success(res.message || `Intervention logged for ${student.name}.`);
        setInterventionNote("");
        setShowInterventionForm(false);
        await loadStudent({ silent: true, force: true });
      }
    } catch (err) {
      toast.error(err.message || "Failed to log intervention.");
    } finally {
      setTriggeringIntervention(false);
    }
  };

  const handleReviewAndNotifyParents = async () => {
    if (!student?.id) return;
    try {
      setReviewingWarning(true);
      const customNote =
        interventionNote.trim() ||
        `G.S. Nyagatare early-warning update for ${student.name}: Attendance ${attendanceRecorded ? `${avgAttendance}%` : "pending"}, Marks ${marksRecorded ? `${avgGrade}%` : "pending"}.`;
      const res = await studentAPI.reviewWarning(student.id, { notifyParent: true, note: customNote });
      if (res?.success) {
        toast.success(res.message || `Warning reviewed and parent notification dispatched.`);
        await loadStudent({ silent: true, force: true });
      }
    } catch (err) {
      toast.error(err.message || "Failed to review warning and notify parents.");
    } finally {
      setReviewingWarning(false);
    }
  };

  const openEditProfile = () => {
    if (!student) return;
    setEditForm({
      name: student.name || "",
      email: student.email || "",
      gender: student.gender || "",
      dateOfBirth: student.dateOfBirth || "",
      fatherName: student.fatherName || "",
      fatherPhone: student.fatherPhone || "",
      fatherEmail: student.fatherEmail || "",
      motherName: student.motherName || "",
      motherPhone: student.motherPhone || "",
      motherEmail: student.motherEmail || "",
      ...guardianContacts(student),
      district: student.district || "",
      sector: student.sector || "",
      cell: student.cell || "",
      village: student.village || "",
    });
    setIsEditOpen(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!student?.id) return;
    if (!editForm.name.trim()) {
      toast.error("Student full name is required.");
      return;
    }
    try {
      setSavingProfile(true);
      const res = await studentAPI.update(student.id, {
        name: editForm.name.trim(),
        email: editForm.email.trim(),
        gender: editForm.gender.trim() || null,
        dateOfBirth: editForm.dateOfBirth.trim() || null,
        fatherName: editForm.fatherName.trim(),
        fatherPhone: editForm.fatherPhone.trim(),
        fatherEmail: editForm.fatherEmail.trim(),
        motherName: editForm.motherName.trim(),
        motherPhone: editForm.motherPhone.trim(),
        motherEmail: editForm.motherEmail.trim(),
        parentPhone: editForm.guardianPhone.trim(),
        parentEmail: editForm.guardianEmail.trim(),
        district: editForm.district.trim(),
        sector: editForm.sector.trim(),
        cell: editForm.cell.trim(),
        village: editForm.village.trim(),
      });
      if (res?.success) {
        toast.success("Student & parent contacts updated.");
        setIsEditOpen(false);
        await loadStudent({ silent: true, force: true });
      }
    } catch (err) {
      toast.error(err.message || "Failed to update student details.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleExportStudentCsv = () => {
    if (!student) return;
    const rows = [
      ["Field", "Value"],
      ["Registration No", student.regNo || student.id],
      ["Full Name", student.name],
      ["Gender", student.gender || ""],
      ["Date of Birth", student.dateOfBirth || ""],
      ["Class / Combination", student.courseCode || student.department],
      ["Assigned Teacher", student.teacherName || "Unassigned"],
      ["Attendance", attendanceRecorded ? `${avgAttendance}%` : "Not recorded"],
      ["CAT / Exam / Average", marksRecorded ? `CAT ${student.cat ?? 0} | Exam ${student.exam ?? 0} | Avg ${avgGrade}%` : "Not recorded"],
      ["Risk Level", `${prediction.status} (${prediction.probability}%)`],
      ["Father", [student.fatherName, student.fatherPhone, student.fatherEmail].filter(Boolean).join(" | ")],
      ["Mother", [student.motherName, student.motherPhone, student.motherEmail].filter(Boolean).join(" | ")],
      ["Residence", locationDisplay],
      ["Warning Reviewed", student.warningReviewed ? `${student.warningReviewedBy || "Staff"} (${student.warningReviewedAt || ""})` : "No"],
    ];
    const csv = rows.map((r) => r.map(csvCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${student.regNo || student.id}-profile.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${student.name}'s student report.`);
  };

  const visibleModules = enrolledModules;
  const gl = getGradeLetter(avgGrade);

  if (loading && !student) {
    return <StudentDetailSkeleton />;
  }

  if (error || !student) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center gap-4 text-center">
        <AlertTriangle className="h-10 w-10 text-[color:var(--risk-high)]" />
        <div>
          <h3 className="text-base font-bold text-foreground">Failed to Load Profile</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            {error || "The requested student could not be found."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate(isTeacher ? "/teacher/student-performance" : "/admin/students")}
          className="inline-flex h-8 items-center gap-1.5 rounded border border-border bg-card px-4 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Students
        </button>
      </div>
    );
  }

  const studentRegDate = student.createdAt
    ? new Date(student.createdAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "On official roster";

  const referralHistory = student.interventions || [];
  const locationParts = [student.village, student.cell, student.sector, student.district]
    .map((p) => String(p || "").trim())
    .filter(Boolean);
  const locationDisplay = locationParts.length ? locationParts.join(", ") : student.address || "";

  return (
    <div className="space-y-6">
      {/* Navigation and live sync status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() =>
            window.history.length > 1
              ? navigate(-1)
              : navigate(isTeacher ? "/teacher/student-performance" : "/admin/students")
          }
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Students
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              socketConnected
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700"
                : "border-amber-500/30 bg-amber-500/10 text-amber-700"
            }`}
          >
            {socketConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {socketConnected ? "Live Sync" : "Offline"}
          </span>

          <button
            type="button"
            onClick={handleExportStudentCsv}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
            title="Download student summary CSV"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>

          <span className="text-xs font-bold text-muted-foreground uppercase font-mono">
            {student.regNo || student.id}
          </span>
        </div>
      </div>

      {/* Roster Header profile card */}
      <div className="flex flex-col gap-4 bg-card border border-border rounded-xl p-6 shadow-sm md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary border-2 border-primary/20 shadow-md shrink-0">
            <span className="text-xl font-extrabold">{student.name?.[0] || "S"}</span>
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground leading-snug">{student.name}</h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Enrolled in <strong className="text-foreground">{student.courseCode || student.department}</strong>
              {student.level ? ` (${student.level})` : ""} &bull; {studentRegDate}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider bg-[color:var(--uk-blue)]/10 text-[color:var(--uk-blue)]">
            G.S. Nyagatare
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${prediction.bg}`}
          >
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
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
              Cumulative Attendance
            </span>
            <Calendar className="h-4 w-4 text-primary" />
          </div>
          {attendanceRecorded ? (
            <>
              <span className="text-2xl font-black text-foreground block">{avgAttendance}%</span>
              <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    avgAttendance >= 85
                      ? "bg-[color:var(--risk-low)]"
                      : avgAttendance >= 75
                        ? "bg-secondary"
                        : "bg-[color:var(--risk-high)]"
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, avgAttendance))}%` }}
                />
              </div>
              {student.attendanceSummary?.totalSessions > 0 && (
                <span className="text-[11px] text-muted-foreground block">
                  {student.attendanceSummary.present} Present &bull; {student.attendanceSummary.absent} Absent
                  {student.attendanceSummary.late > 0 ? ` • ${student.attendanceSummary.late} Late` : ""}
                  {student.attendanceSummary.excused > 0 ? ` • ${student.attendanceSummary.excused} Excused` : ""}
                </span>
              )}
            </>
          ) : (
            <div className="space-y-1">
              <span className="text-base font-bold text-muted-foreground block">No roll-call yet</span>
              <span className="text-[11px] text-muted-foreground block">
                Record attendance in class register to calculate rate.
              </span>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-border/60 pb-2">
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
              Cumulative Grade
            </span>
            <Award className="h-4 w-4 text-primary" />
          </div>
          {marksRecorded ? (
            <>
              <span className={`text-2xl font-black block ${gl.color}`}>
                {avgGrade}% ({gl.letter})
              </span>
              <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    avgGrade >= 75
                      ? "bg-[color:var(--risk-low)]"
                      : avgGrade >= 55
                        ? "bg-secondary"
                        : "bg-[color:var(--risk-high)]"
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, avgGrade))}%` }}
                />
              </div>
            </>
          ) : (
            <div className="space-y-1">
              <span className="text-base font-bold text-muted-foreground block">No marks yet</span>
              <span className="text-[11px] text-muted-foreground block">
                Enter CAT / Exam scores to calculate grade average.
              </span>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-border/60 pb-2">
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
              Total Referrals
            </span>
            <HeartHandshake className="h-4 w-4 text-primary" />
          </div>
          <span className="text-2xl font-black text-foreground block">
            {referralHistory.length} {referralHistory.length === 1 ? "Cycle" : "Cycles"}
          </span>
          <span className="text-[11px] text-muted-foreground block">Logged support interventions</span>
        </div>
      </div>

      {/* Class/Subject Analytics Breakdown */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-primary" />
            <h3 className="text-base font-bold text-foreground">
              {isTeacher ? "Assigned Class Record" : "Class & Predictive Risk Breakdown"}
            </h3>
          </div>
          {isTeacher && student.moduleId && (
            <div className="flex items-center gap-2">
              <AllowedLink
                to={`/teacher/attendance?moduleId=${encodeURIComponent(student.moduleId)}`}
                className="inline-flex h-7 px-2.5 items-center gap-1 rounded border border-border bg-card text-foreground hover:text-primary hover:border-primary text-[11px] font-semibold"
              >
                <ClipboardCheck className="h-3 w-3" /> Attendance
              </AllowedLink>
              <AllowedLink
                to={`/teacher/enter-marks?moduleId=${encodeURIComponent(student.moduleId)}`}
                className="inline-flex h-7 px-2.5 items-center gap-1 rounded border border-border bg-card text-foreground hover:text-primary hover:border-primary text-[11px] font-semibold"
              >
                <Edit2 className="h-3 w-3" /> Enter Marks
              </AllowedLink>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border text-xs">
            <thead className="bg-muted/30">
              <tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                <th className="px-4 py-3">Class Code</th>
                <th className="px-4 py-3">Class / Subject</th>
                <th className="px-4 py-3">Assigned Teacher</th>
                <th className="px-4 py-3 text-center">Attendance</th>
                <th className="px-4 py-3 text-center">Current Grade</th>
                <th className="px-4 py-3 text-center">AI Risk Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card text-foreground">
              {visibleModules.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground font-semibold">
                    No active class enrollment found for this student.
                  </td>
                </tr>
              ) : (
                visibleModules.map((mod, idx) => {
                  const gradeInfo = getGradeLetter(mod.grade);
                  const isTaughtByMe =
                    isTeacher &&
                    (!mod.teacherId ||
                      mod.teacherId === currentUser?.id ||
                      mod.teacher === currentUser?.name);
                  return (
                    <tr key={idx} className="hover:bg-accent/10 transition-colors">
                      <td className="px-4 py-3 font-mono font-bold text-primary">
                        {isTeacher && mod.moduleId ? (
                          <AllowedLink to={`/teacher/my-classes/${mod.moduleId}`} className="hover:underline">
                            {mod.code}
                          </AllowedLink>
                        ) : (
                          mod.code
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold">{mod.name}</td>
                      <td className="px-4 py-3 text-muted-foreground">{mod.teacher}</td>
                      <td className="px-4 py-3 text-center">
                        {mod.attendanceRecorded ? (
                          <div className="flex flex-col items-center gap-1">
                            <span className="font-bold">{Math.round(mod.attendance)}%</span>
                            <div className="h-1 w-16 bg-muted rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  mod.attendance >= 85
                                    ? "bg-[color:var(--risk-low)]"
                                    : mod.attendance >= 75
                                      ? "bg-secondary"
                                      : "bg-[color:var(--risk-high)]"
                                }`}
                                style={{ width: `${Math.min(100, Math.max(0, mod.attendance))}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">Not recorded</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {mod.marksRecorded ? (
                          <div className="space-y-0.5">
                            <span className={`font-bold block ${gradeInfo.color}`}>
                              {Math.round(mod.grade)}% ({gradeInfo.letter})
                            </span>
                            <span className="text-[10px] text-muted-foreground font-mono block">
                              CAT {Number(student.cat || 0)}/{mod.maxCat || 40} &bull; Exam {Number(student.exam || 0)}/{mod.maxExam || 60}
                            </span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">Not recorded</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                            mod.riskLevel === "High"
                              ? "bg-[color:var(--risk-high)]/15 text-[color:var(--risk-high)]"
                              : mod.riskLevel === "Medium"
                                ? "bg-[color:var(--risk-medium)]/20 text-[color:var(--risk-medium)]"
                                : "bg-[color:var(--risk-low)]/15 text-[color:var(--risk-low)]"
                          }`}
                        >
                          {mod.riskLevel} Risk
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {isTaughtByMe ? (
                          <AllowedLink
                            to={`/teacher/enter-marks?moduleId=${encodeURIComponent(mod.moduleId || "")}`}
                            className="inline-flex h-7 px-2.5 items-center gap-1 rounded border border-border bg-card text-muted-foreground hover:text-primary hover:border-primary transition-colors cursor-pointer text-[10px] font-bold shadow-xs"
                            title="Input student marks"
                          >
                            <Edit2 className="h-3 w-3" /> Input Marks
                          </AllowedLink>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground bg-muted px-2 py-0.5 rounded font-medium">
                            <Lock className="h-2.5 w-2.5" /> View-Only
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
        {/* Left Side: Student & Family Details + Conduct and Fees */}
        <div className="md:col-span-1 space-y-6">
          <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <User className="h-5 w-5 text-primary" />
                <h3 className="text-sm font-bold text-foreground">Student &amp; Family Details</h3>
              </div>
              <button
                type="button"
                onClick={openEditProfile}
                className="inline-flex h-7 items-center gap-1 rounded border border-border bg-background px-2 text-[11px] font-semibold text-foreground hover:border-primary hover:text-primary cursor-pointer"
                title="Edit student & parent contact details"
              >
                <Edit2 className="h-3 w-3" /> Edit
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-muted-foreground">
              {student.regNo && (
                <div className="flex items-center justify-between gap-2 border-b border-border/40 pb-1.5">
                  <span>Registration No</span>
                  <span className="font-mono font-semibold text-foreground">{student.regNo}</span>
                </div>
              )}
              {student.gender && (
                <div className="flex items-center justify-between gap-2 border-b border-border/40 pb-1.5">
                  <span>Gender</span>
                  <span className="font-semibold text-foreground">{student.gender}</span>
                </div>
              )}
              {student.dateOfBirth && (
                <div className="flex items-center justify-between gap-2 border-b border-border/40 pb-1.5">
                  <span>Date of Birth</span>
                  <span className="font-semibold text-foreground">{student.dateOfBirth}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 border-b border-border/40 pb-1.5">
                <span className="flex items-center gap-1.5">
                  <GraduationCap className="h-3.5 w-3.5 text-primary shrink-0" /> Combination
                </span>
                <span className="text-foreground font-semibold text-right">{student.department}</span>
              </div>
              {student.email && (
                <div className="flex items-center justify-between gap-2 border-b border-border/40 pb-1.5">
                  <span className="flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-primary shrink-0" /> Student Email
                  </span>
                  <span className="truncate text-foreground font-semibold">{student.email}</span>
                </div>
              )}
              {locationDisplay && (
                <div className="flex items-start justify-between gap-2 border-b border-border/40 pb-1.5">
                  <span className="flex items-center gap-1.5 shrink-0">
                    <MapPin className="h-3.5 w-3.5 text-primary shrink-0" /> Residence
                  </span>
                  <span className="text-foreground font-semibold text-right">{locationDisplay}</span>
                </div>
              )}

              {(student.fatherName ||
                student.motherName ||
                student.parentName ||
                student.fatherPhone ||
                student.motherPhone ||
                student.parentPhone) && (
                <div className="pt-2 space-y-2 border-t border-border/60">
                  <span className="flex items-center gap-1.5 text-[10px] uppercase font-bold tracking-wider text-foreground">
                    <Users className="h-3.5 w-3.5 text-primary" /> Parent / Guardian Contacts
                  </span>
                  {(student.fatherName || student.fatherPhone || student.fatherEmail) && (
                    <div className="rounded-lg bg-muted/30 p-2 space-y-0.5">
                      <div className="font-semibold text-foreground">
                        Father: {student.fatherName || "Not named"}
                      </div>
                      {student.fatherPhone && (
                        <div className="flex items-center gap-1 text-[11px]">
                          <Phone className="h-3 w-3 text-primary" /> {student.fatherPhone}
                        </div>
                      )}
                      {student.fatherEmail && (
                        <div className="flex items-center gap-1 text-[11px] truncate">
                          <Mail className="h-3 w-3 text-primary" /> {student.fatherEmail}
                        </div>
                      )}
                    </div>
                  )}
                  {(student.motherName || student.motherPhone || student.motherEmail) && (
                    <div className="rounded-lg bg-muted/30 p-2 space-y-0.5">
                      <div className="font-semibold text-foreground">
                        Mother: {student.motherName || "Not named"}
                      </div>
                      {student.motherPhone && (
                        <div className="flex items-center gap-1 text-[11px]">
                          <Phone className="h-3 w-3 text-primary" /> {student.motherPhone}
                        </div>
                      )}
                      {student.motherEmail && (
                        <div className="flex items-center gap-1 text-[11px] truncate">
                          <Mail className="h-3 w-3 text-primary" /> {student.motherEmail}
                        </div>
                      )}
                    </div>
                  )}
                  {!student.fatherName &&
                    !student.motherName &&
                    (student.parentName || student.parentPhone || student.parentEmail) && (
                      <div className="rounded-lg bg-muted/30 p-2 space-y-0.5">
                        {student.parentName && (
                          <div className="font-semibold text-foreground">{student.parentName}</div>
                        )}
                        {student.parentPhone && (
                          <div className="flex items-center gap-1 text-[11px]">
                            <Phone className="h-3 w-3 text-primary" /> {student.parentPhone}
                          </div>
                        )}
                        {student.parentEmail && (
                          <div className="flex items-center gap-1 text-[11px] truncate">
                            <Mail className="h-3 w-3 text-primary" /> {student.parentEmail}
                          </div>
                        )}
                      </div>
                    )}
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <span className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-primary shrink-0" /> Roster Date
                </span>
                <span className="text-foreground font-semibold">{studentRegDate}</span>
              </div>
            </div>
          </div>

          {/* Conduct and school fees */}
          <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-2 border-b border-border pb-3 justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="h-5 w-5 text-primary" />
                <h3 className="text-sm font-bold text-foreground">Conduct & School Fees</h3>
              </div>
              {(!hasStoredDiscipline || !hasStoredFees) && (
                <span className="text-[10px] text-muted-foreground font-medium">Not recorded yet</span>
              )}
            </div>

            <div className="space-y-4">
              {/* Conduct Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1 font-semibold text-foreground">
                    <Scale className="h-3.5 w-3.5 text-primary" /> Conduct
                  </span>
                  <span className="font-bold text-foreground bg-muted/60 px-1.5 py-0.5 rounded font-mono">
                    {disciplineScore === null ? "Not recorded" : `${disciplineScore}/100`}
                  </span>
                </div>
                <input
                  type="range"
                  min="30"
                  max="100"
                  aria-label="Conduct score"
                  value={disciplineScore ?? 30}
                  onChange={(e) => setDisciplineScore(parseInt(e.target.value, 10))}
                  className="w-full h-1 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                />
                <div className="flex items-center justify-between text-[9px] text-muted-foreground font-semibold">
                  <span>Poor</span>
                  <span>Good</span>
                  <span>Excellent</span>
                </div>
              </div>

              {/* Tuition Fees Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1 font-semibold text-foreground">
                    <Landmark className="h-3.5 w-3.5 text-primary" /> School Fees Paid
                  </span>
                  <span className="font-bold text-foreground bg-muted/60 px-1.5 py-0.5 rounded font-mono">
                    {feesPaidPercent === null ? "Not recorded" : `${feesPaidPercent}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  aria-label="School fees paid"
                  value={feesPaidPercent ?? 0}
                  onChange={(e) => setFeesPaidPercent(parseInt(e.target.value, 10))}
                  className="w-full h-1 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                />
                <div className="flex items-center justify-between text-[9px] text-muted-foreground font-semibold">
                  <span>0%</span>
                  <span>50%</span>
                  <span>100%</span>
                </div>
              </div>

              {(disciplineScore !== null || feesPaidPercent !== null) && (
                <button
                  type="button"
                  onClick={() => {
                    setDisciplineScore(null);
                    setFeesPaidPercent(null);
                  }}
                  className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  Set both to "Not recorded"
                </button>
              )}
              <button
                type="button"
                disabled={runningAnalyzer}
                onClick={handleRerunAnalyzer}
                className="w-full mt-2 inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[color:var(--uk-blue)] hover:bg-[color:var(--uk-blue)]/90 text-white text-xs font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-md hover:shadow-lg active:scale-[0.98]"
              >
                {runningAnalyzer ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Cpu className="h-3.5 w-3.5" />
                    <span>Save and check risk</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Right Side: AI retention and Referral logs */}
        <div className="md:col-span-2 space-y-6">
          <div className={`rounded-xl border p-5 shadow-sm space-y-4 bg-card ${prediction.border}`}>
            <div className="flex items-center gap-2 border-b border-border/80 pb-3 justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="h-5 w-5 text-primary" />
                <h3 className="text-sm font-bold text-foreground">AI Predictive Retention Intelligence</h3>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider ${prediction.bg}`}
              >
                {attendanceRecorded || marksRecorded ? `${prediction.status} risk` : "No data yet"}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 text-xs">
              <div className="space-y-3">
                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
                    Overall Dropout Probability
                  </span>
                  <div className="flex items-baseline gap-1.5">
                    <span className={`text-3xl font-black ${prediction.color}`}>
                      {attendanceRecorded || marksRecorded ? `${prediction.probability}%` : "Not enough data"}
                    </span>
                  </div>
                </div>
                <div className="h-3 w-full bg-muted rounded-full overflow-hidden border border-border">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      prediction.status === "Low"
                        ? "bg-[color:var(--risk-low)]"
                        : prediction.status === "Medium"
                          ? "bg-[color:var(--risk-medium)]"
                          : "bg-[color:var(--risk-high)]"
                    }`}
                    style={{ width: attendanceRecorded || marksRecorded ? `${Math.min(100, Math.max(0, prediction.probability))}%` : 0 }}
                  />
                </div>
              </div>

              <div className="rounded-lg border border-border bg-muted/20 p-3.5 space-y-2">
                <span className="text-[10px] uppercase font-extrabold text-muted-foreground tracking-wider block border-b border-border/60 pb-1">
                  AI Analytical Drivers
                </span>
                <div className="space-y-1.5 text-[11px] font-semibold">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Class Attendance Weight:</span>
                    <span
                      className={
                        !attendanceRecorded
                          ? "text-muted-foreground"
                          : avgAttendance < 75
                            ? "text-[color:var(--risk-high)]"
                            : "text-foreground"
                      }
                    >
                      {!attendanceRecorded
                        ? "Not recorded"
                        : avgAttendance >= 85
                          ? "Excellent (Low)"
                          : avgAttendance >= 75
                            ? "Standard (Medium)"
                            : "Critical (High)"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Academic Grade Weight:</span>
                    <span
                      className={
                        !marksRecorded
                          ? "text-muted-foreground"
                          : avgGrade < 55
                            ? "text-[color:var(--risk-high)]"
                            : "text-foreground"
                      }
                    >
                      {!marksRecorded
                        ? "Not recorded"
                        : avgGrade >= 75
                          ? "Excellent (Low)"
                          : avgGrade >= 55
                            ? "Standard (Medium)"
                            : "Critical (High)"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Discipline Conduct Weight:</span>
                    <span
                      className={
                        !hasStoredDiscipline
                          ? "text-muted-foreground"
                          : disciplineScore < 70
                            ? "text-[color:var(--risk-high)]"
                            : "text-foreground"
                      }
                    >
                      {!hasStoredDiscipline
                        ? "Not recorded"
                        : disciplineScore >= 85
                          ? "Excellent (Low)"
                          : disciplineScore >= 70
                            ? "Standard (Medium)"
                            : "Critical (High)"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Tuition Payment Weight:</span>
                    <span
                      className={
                        !hasStoredFees
                          ? "text-muted-foreground"
                          : feesPaidPercent < 50
                            ? "text-[color:var(--risk-high)]"
                            : "text-foreground"
                      }
                    >
                      {!hasStoredFees
                        ? "Not recorded"
                        : feesPaidPercent >= 75
                          ? "Cleared (Low)"
                          : feesPaidPercent >= 50
                            ? "Standard (Medium)"
                            : "Critical (High)"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-lg bg-muted/30 p-3.5 border border-border/60 space-y-1">
              <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block mb-1">
                AI Recommendation Summary
              </span>
              <p className="text-xs text-muted-foreground leading-relaxed">{getPredictionAnalysisText()}</p>
            </div>

            {student?.aiRecommendations && student.aiRecommendations.length > 0 && (
              <div className="rounded-lg bg-primary/5 p-3.5 border border-primary/10 space-y-2.5">
                <span className="text-[10px] uppercase font-black text-primary tracking-wider block border-b border-primary/10 pb-1">
                  G.S. Nyagatare Actionable AI Interventions
                </span>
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

          <TermHistory rows={student.termHistory} />

          {/* Recent Roll-Call History */}
          <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-5 w-5 text-primary" />
                <h3 className="text-sm font-bold text-foreground">Recent Roll-Call History</h3>
              </div>
              <span className="text-xs text-muted-foreground font-semibold">
                {student.attendanceSummary?.totalSessions || 0} Total Sessions
              </span>
            </div>

            {!student.recentAttendance || student.recentAttendance.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-4 font-semibold">
                No roll-call sessions recorded yet for this student.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-border text-xs">
                  <thead className="bg-muted/30">
                    <tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Session</th>
                      <th className="px-3 py-2">Class</th>
                      <th className="px-3 py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border bg-card">
                    {student.recentAttendance.map((rec, idx) => {
                      const stLower = String(rec.status || "").toLowerCase();
                      const pillClass =
                        stLower === "present"
                          ? "bg-emerald-500/10 text-emerald-700"
                          : stLower === "absent"
                            ? "bg-red-500/10 text-red-600"
                            : stLower === "late"
                              ? "bg-amber-500/15 text-amber-700"
                              : "bg-blue-500/10 text-blue-700";
                      return (
                        <tr key={rec.id || idx} className="hover:bg-accent/10">
                          <td className="px-3 py-2 font-mono text-muted-foreground">{rec.date || "-"}</td>
                          <td className="px-3 py-2 font-semibold text-foreground">{rec.sessionName}</td>
                          <td className="px-3 py-2 font-mono text-primary font-semibold">
                            {rec.moduleCode || rec.moduleName}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${pillClass}`}
                            >
                              {rec.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Referral & Intervention Ledger */}
          <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <MessageSquare className="h-5 w-5 text-primary" />
                <h3 className="text-sm font-bold text-foreground">Referral &amp; Intervention Ledger</h3>
                {student.warningReviewed && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                    Reviewed{student.warningReviewedAt ? ` (${student.warningReviewedAt})` : ""}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={reviewingWarning}
                  onClick={handleReviewAndNotifyParents}
                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded border border-border bg-card px-3 text-xs font-bold text-foreground hover:border-primary hover:text-primary transition-colors cursor-pointer disabled:opacity-50"
                >
                  {reviewingWarning ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <BellRing className="h-3.5 w-3.5 text-primary" />
                  )}
                  Notify Parents
                </button>
                <button
                  type="button"
                  onClick={() => setShowInterventionForm((prev) => !prev)}
                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded bg-primary px-3 text-xs font-bold text-primary-foreground hover:bg-primary/95 transition-transform active:scale-95 shadow-sm cursor-pointer"
                >
                  {showInterventionForm ? "Close Form" : "Log Intervention"}
                </button>
              </div>
            </div>

            {showInterventionForm && (
              <div className="rounded-lg border border-border bg-muted/20 p-4 space-y-3 text-xs">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                      Intervention Type
                    </label>
                    <select
                      value={interventionType}
                      onChange={(e) => setInterventionType(e.target.value)}
                      className="h-8 w-full rounded-lg border border-border bg-background px-2.5 text-xs font-semibold"
                    >
                      <option value="Counseling Referral">Counseling Referral</option>
                      <option value="Academic Support & Tutoring">Academic Support &amp; Tutoring</option>
                      <option value="Parent Meeting Request">Parent Meeting Request</option>
                      <option value="Attendance Follow-up">Attendance Follow-up</option>
                    </select>
                  </div>
                  <div className="flex items-end justify-end">
                    <button
                      type="button"
                      disabled={triggeringIntervention}
                      onClick={triggerIntervention}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
                    >
                      {triggeringIntervention && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Save &amp; Dispatch
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                    Intervention / Follow-up Note (dispatched to parents when contacts are set)
                  </label>
                  <textarea
                    rows={2}
                    value={interventionNote}
                    onChange={(e) => setInterventionNote(e.target.value)}
                    placeholder={`Enter guidance note or action plan for ${student.name}...`}
                    className="w-full rounded-lg border border-border bg-background p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </div>
            )}

            <div className="relative border-l border-border/80 pl-6 ml-3 space-y-6">
              {referralHistory.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4 font-semibold">
                  No active counseling or intervention cycles logged.
                </p>
              ) : (
                referralHistory.map((item, index) => (
                  <div key={item.id || index} className="relative">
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
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                          item.status === "completed" || item.status === "Parent Notified"
                            ? "bg-[color:var(--risk-low)]/10 text-[color:var(--risk-low)]"
                            : "bg-secondary/15 text-secondary"
                        }`}
                      >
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

      {/* Edit Student & Parent Contacts Modal */}
      {isEditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="text-base font-bold text-foreground">Edit Student &amp; Parent Details</h2>
                <p className="text-xs text-muted-foreground">
                  Update learner bio, residence, and parent SMS/email contacts for {student.name}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditOpen(false)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-semibold text-foreground block mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3"
                  />
                </div>
                <div>
                  <label className="font-semibold text-foreground block mb-1">Student Email</label>
                  <input
                    type="email"
                    value={editForm.email}
                    onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3"
                  />
                </div>
                <div>
                  <label className="font-semibold text-foreground block mb-1">Gender</label>
                  <select
                    value={editForm.gender}
                    onChange={(e) => setEditForm((f) => ({ ...f, gender: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3"
                  >
                    <option value="">Not specified</option>
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-foreground block mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={editForm.dateOfBirth}
                    onChange={(e) => setEditForm((f) => ({ ...f, dateOfBirth: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3"
                  />
                </div>
              </div>

              <div className="border-t border-border pt-3 grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="font-semibold text-foreground block mb-1">Father&apos;s Name</label>
                  <input
                    type="text"
                    value={editForm.fatherName}
                    onChange={(e) => setEditForm((f) => ({ ...f, fatherName: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3"
                  />
                </div>
                <div>
                  <label className="font-semibold text-foreground block mb-1">Father&apos;s Phone</label>
                  <input
                    type="text"
                    value={editForm.fatherPhone}
                    onChange={(e) => setEditForm((f) => ({ ...f, fatherPhone: e.target.value }))}
                    placeholder="+250 7..."
                    className="h-9 w-full rounded-lg border border-border bg-background px-3"
                  />
                </div>
                <div>
                  <label className="font-semibold text-foreground block mb-1">Father&apos;s Email</label>
                  <input
                    type="email"
                    value={editForm.fatherEmail}
                    onChange={(e) => setEditForm((f) => ({ ...f, fatherEmail: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3"
                  />
                </div>
                <div>
                  <label className="font-semibold text-foreground block mb-1">Mother&apos;s Name</label>
                  <input
                    type="text"
                    value={editForm.motherName}
                    onChange={(e) => setEditForm((f) => ({ ...f, motherName: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3"
                  />
                </div>
                <div>
                  <label className="font-semibold text-foreground block mb-1">Mother&apos;s Phone</label>
                  <input
                    type="text"
                    value={editForm.motherPhone}
                    onChange={(e) => setEditForm((f) => ({ ...f, motherPhone: e.target.value }))}
                    placeholder="+250 7..."
                    className="h-9 w-full rounded-lg border border-border bg-background px-3"
                  />
                </div>
                <div>
                  <label className="font-semibold text-foreground block mb-1">Mother&apos;s Email</label>
                  <input
                    type="email"
                    value={editForm.motherEmail}
                    onChange={(e) => setEditForm((f) => ({ ...f, motherEmail: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {[["guardianPhone", "Other guardian's phone", "0788123456"], ["guardianEmail", "Other guardian's email", ""]].map(([key, label, hint]) => (
                  <div key={key}>
                    <label htmlFor={key} className="font-semibold text-foreground block mb-1">{label}</label>
                    <input
                      id={key}
                      type="text"
                      value={editForm[key]}
                      placeholder={hint}
                      onChange={(e) => setEditForm((f) => ({ ...f, [key]: e.target.value }))}
                      className="h-9 w-full rounded-lg border border-border bg-background px-3"
                    />
                  </div>
                ))}
              </div>

              <div className="border-t border-border pt-3 grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="font-semibold text-foreground block mb-1">District</label>
                  <input
                    type="text"
                    value={editForm.district}
                    onChange={(e) => setEditForm((f) => ({ ...f, district: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3"
                  />
                </div>
                <div>
                  <label className="font-semibold text-foreground block mb-1">Sector</label>
                  <input
                    type="text"
                    value={editForm.sector}
                    onChange={(e) => setEditForm((f) => ({ ...f, sector: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3"
                  />
                </div>
                <div>
                  <label className="font-semibold text-foreground block mb-1">Cell</label>
                  <input
                    type="text"
                    value={editForm.cell}
                    onChange={(e) => setEditForm((f) => ({ ...f, cell: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3"
                  />
                </div>
                <div>
                  <label className="font-semibold text-foreground block mb-1">Village</label>
                  <input
                    type="text"
                    value={editForm.village}
                    onChange={(e) => setEditForm((f) => ({ ...f, village: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsEditOpen(false)}
                  className="inline-flex h-9 items-center rounded-lg border border-border bg-card px-4 font-semibold text-foreground hover:bg-muted cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
                >
                  {savingProfile ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
