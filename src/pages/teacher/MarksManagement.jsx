import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  Search,
  Save,
  AlertTriangle,
  CheckCircle2,
  GraduationCap,
  Award,
  TrendingUp,
  Wifi,
  WifiOff,
  Download,
  Loader2,
  BookOpen,
  Plus,
  Trash2,
  ClipboardList,
  Printer,
  Edit2,
  X,
  ArrowRight,
} from "lucide-react";
import { useModuleStore } from "@/stores/moduleStore";
import { useAuthStore } from "@/stores/authStore";
import { studentAPI, settingsAPI, marksAPI } from "@/lib/api";
import { socket } from "@/lib/socket";
import { toast } from "sonner";
import SupportList from "@/components/shared/SupportList";

const CACHE_TTL_MS = 60 * 1000;

const ASSESSMENT_TYPES = [
  { key: "quiz", label: "Quiz", defaultMax: 20, badge: "bg-sky-500/15 text-sky-700 border-sky-500/30" },
  { key: "test", label: "Test", defaultMax: 30, badge: "bg-indigo-500/15 text-indigo-700 border-indigo-500/30" },
  { key: "midterm", label: "Mid Term", defaultMax: 50, badge: "bg-amber-500/15 text-amber-700 border-amber-500/30" },
  { key: "final_exam", label: "Final Exam", defaultMax: 60, badge: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30" },
];

const getCacheKey = (uid, modId) => `GSN_marks_cache_${uid || "anon"}_${modId || "none"}`;

const readMarksCache = (uid, modId) => {
  if (!modId) return null;
  try {
    const raw = sessionStorage.getItem(getCacheKey(uid, modId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.ts !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
};

const writeMarksCache = (uid, modId, students, assessments, thresholds) => {
  if (!modId) return;
  try {
    sessionStorage.setItem(
      getCacheKey(uid, modId),
      JSON.stringify({
        ts: Date.now(),
        students,
        assessments,
        thresholds,
      })
    );
  } catch {
    // ignore storage quota errors
  }
};

const clearMarksCache = (uid, modId) => {
  try {
    if (modId) {
      sessionStorage.removeItem(getCacheKey(uid, modId));
    } else {
      for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
        const key = sessionStorage.key(i);
        if (key && key.startsWith(`GSN_marks_cache_${uid || "anon"}_`)) {
          sessionStorage.removeItem(key);
        }
      }
    }
  } catch {
    // ignore storage access errors
  }
};

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function printHtmlViaIframe(html) {
  const existing = document.getElementById("gsn-print-frame");
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }
  const iframe = document.createElement("iframe");
  iframe.id = "gsn-print-frame";
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    window.print();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
  }, 250);
}

function getTypeMeta(typeKey) {
  return ASSESSMENT_TYPES.find((t) => t.key === typeKey) || ASSESSMENT_TYPES[0];
}

function buildSuggestedTitle(typeKey, assessments = []) {
  const meta = getTypeMeta(typeKey);
  const count = assessments.filter((a) => a.type === typeKey).length;
  if (typeKey === "final_exam") return count === 0 ? "Final Exam" : `Final Exam ${count + 1}`;
  if (typeKey === "midterm") return count === 0 ? "Mid-Term Exam" : `Mid-Term ${count + 1}`;
  return `${meta.label} ${count + 1}`;
}

const MarksSkeleton = () => (
  <div className="space-y-6 animate-pulse">
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
      {[0, 1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-100 dark:border-slate-700 shadow-sm space-y-3"
        >
          <div className="h-3.5 w-28 rounded bg-slate-200 dark:bg-slate-700" />
          <div className="h-8 w-20 rounded bg-slate-200 dark:bg-slate-700" />
        </div>
      ))}
    </div>
    <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm overflow-hidden">
      <div className="p-4 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
        <div className="h-9 w-72 rounded-xl bg-slate-200 dark:bg-slate-700" />
        <div className="h-6 w-40 rounded-lg bg-slate-200 dark:bg-slate-700" />
      </div>
      <div className="p-6 space-y-4">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="grid grid-cols-6 gap-4 items-center">
            <div className="col-span-2 flex items-center gap-3">
              <div className="h-9 w-9 rounded-full bg-slate-200 dark:bg-slate-700" />
              <div className="space-y-1.5 flex-1">
                <div className="h-4 w-36 rounded bg-slate-200 dark:bg-slate-700" />
                <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-700" />
              </div>
            </div>
            <div className="h-8 rounded-lg bg-slate-200 dark:bg-slate-700" />
            <div className="h-8 rounded-lg bg-slate-200 dark:bg-slate-700" />
            <div className="h-6 w-16 mx-auto rounded bg-slate-200 dark:bg-slate-700" />
            <div className="h-8 rounded-lg bg-slate-200 dark:bg-slate-700" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

export default function MarksManagement() {
  const { modules, loading: modulesLoading, fetchModules } = useModuleStore();
  const user = useAuthStore((s) => s.user);
  const uid = user?.id || "anon";

  const [searchParams, setSearchParams] = useSearchParams();
  const initialModuleId = searchParams.get("moduleId") || "";

  const [selectedModuleId, setSelectedModuleId] = useState(initialModuleId);
  const [students, setStudents] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [thresholds, setThresholds] = useState(null);

  // Active Assessment Composer State (Quiz, Test, Mid Term, Final Exam + custom Max Marks)
  const [activeAssessmentId, setActiveAssessmentId] = useState("");
  const [assessmentType, setAssessmentType] = useState("quiz");
  const [assessmentTitle, setAssessmentTitle] = useState("Quiz 1");
  const [maxMarks, setMaxMarks] = useState(20);
  const [assessmentDate, setAssessmentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [scoreInputs, setScoreInputs] = useState({}); // { [studentId]: string|number }
  const [dirtyIds, setDirtyIds] = useState(() => new Set());
  const [disciplineEdits, setDisciplineEdits] = useState({});

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [isSheetVisible, setIsSheetVisible] = useState(false);
  const [justSavedAssessment, setJustSavedAssessment] = useState(null);
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const skipAutoResetRef = useRef(false);
  const [modalForm, setModalForm] = useState({
    moduleId: "",
    type: "quiz",
    title: "Quiz 1",
    maxMarks: 20,
    date: new Date().toISOString().slice(0, 10),
  });
  const [isConnected, setIsConnected] = useState(socket.connected);

  useEffect(() => {
    fetchModules();
  }, [fetchModules]);

  useEffect(() => {
    const onConnect = () => setIsConnected(true);
    const onDisconnect = () => setIsConnected(false);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
    };
  }, []);

  useEffect(() => {
    if (modules.length === 0) return;
    const exists = modules.some((m) => m.id === selectedModuleId);
    if (!selectedModuleId || !exists) {
      const firstId = modules[0].id;
      setSelectedModuleId(firstId);
      setSearchParams({ moduleId: firstId }, { replace: true });
    }
  }, [modules, selectedModuleId, setSearchParams]);

  const activeModuleObj = useMemo(
    () => modules.find((m) => m.id === selectedModuleId) || null,
    [modules, selectedModuleId]
  );

  const loadIntoEditor = useCallback((assObj, typeFallback = "quiz", allAssessments = []) => {
    if (assObj) {
      setActiveAssessmentId(assObj.id);
      setAssessmentType(assObj.type || "quiz");
      setAssessmentTitle(assObj.title || getTypeMeta(assObj.type).label);
      setMaxMarks(Number(assObj.maxMarks || 20));
      setAssessmentDate(assObj.date || new Date().toISOString().slice(0, 10));
      const mapped = {};
      Object.entries(assObj.scores || {}).forEach(([sid, val]) => {
        if (val !== undefined && val !== null) mapped[sid] = String(val);
      });
      setScoreInputs(mapped);
      setIsSheetVisible(true);
    } else {
      const meta = getTypeMeta(typeFallback);
      setActiveAssessmentId("");
      setAssessmentType(meta.key);
      setAssessmentTitle(buildSuggestedTitle(meta.key, allAssessments));
      setMaxMarks(meta.defaultMax);
      setAssessmentDate(new Date().toISOString().slice(0, 10));
      setScoreInputs({});
    }
    setDirtyIds(new Set());
  }, []);

  const loadModuleData = useCallback(
    async (modId, { force = false, silent = false, preserveAssessmentId = null, keepEditor = false } = {}) => {
      if (!modId) {
        setStudents([]);
        setAssessments([]);
        setLoading(false);
        return;
      }

      const cached = !force ? readMarksCache(uid, modId) : null;
      const cacheFresh = cached && Date.now() - cached.ts < CACHE_TTL_MS;

      if (cached) {
        const cachedAssessments = Array.isArray(cached.assessments) ? cached.assessments : [];
        setStudents(Array.isArray(cached.students) ? cached.students : []);
        setAssessments(cachedAssessments);
        if (cached.thresholds) setThresholds(cached.thresholds);
        if (cacheFresh) {
          if (skipAutoResetRef.current) {
            skipAutoResetRef.current = false;
          } else if (cachedAssessments.length > 0 && !activeAssessmentId) {
            loadIntoEditor(cachedAssessments[0]);
          }
          setLoading(false);
          return;
        }
        setLoading(false);
      } else if (!silent) {
        setLoading(true);
      }

      try {
        const [stuRes, assRes, setRes] = await Promise.all([
          studentAPI.getAll({ moduleId: modId }),
          marksAPI.getAssessments(modId).catch(() => ({ assessments: [] })),
          settingsAPI.get().catch(() => null),
        ]);

        const fetchedStudents =
          stuRes?.success && Array.isArray(stuRes.students)
            ? stuRes.students.map((s) => ({
                ...s,
                cat: Number(s.cat ?? 0),
                exam: Number(s.exam ?? 0),
                avgGrade: Number(s.avgGrade ?? 0),
                attendance: Number(s.attendance ?? 0),
                marksRecorded: s.marksRecorded !== false,
                discipline: s.discipline || "Excellent",
              }))
            : [];

        const fetchedAssessments = Array.isArray(assRes?.assessments) ? assRes.assessments : [];
        const fetchedThresholds =
          setRes?.success && setRes.settings
            ? {
                attendanceLimit: Number(setRes.settings.attendanceLimit),
                gpaWarningLimit: Number(setRes.settings.gpaWarningLimit),
              }
            : null;

        setStudents(fetchedStudents);
        setAssessments(fetchedAssessments);
        if (fetchedThresholds) setThresholds(fetchedThresholds);

        if (skipAutoResetRef.current) {
          skipAutoResetRef.current = false;
        } else if (keepEditor) {
          // Someone else saved something: leave the marks being typed alone.
        } else if (preserveAssessmentId) {
          const matched = fetchedAssessments.find((a) => a.id === preserveAssessmentId);
          if (matched) loadIntoEditor(matched);
        } else if (!activeAssessmentId) {
          if (fetchedAssessments.length > 0) {
            loadIntoEditor(fetchedAssessments[0]);
          } else {
            loadIntoEditor(null, "quiz", []);
            setIsSheetVisible(false);
          }
        }

        writeMarksCache(uid, modId, fetchedStudents, fetchedAssessments, fetchedThresholds);
      } catch (err) {
        if (!cached) {
          toast.error(err?.response?.data?.message || "Failed to load class marks from database");
        }
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [uid, loadIntoEditor]
  );

  useEffect(() => {
    if (!selectedModuleId) {
      if (!modulesLoading && modules.length === 0) {
        setLoading(false);
      }
      return;
    }
    loadModuleData(selectedModuleId);
  }, [selectedModuleId, modulesLoading, modules.length, loadModuleData]);

  useEffect(() => {
    const handleDbChange = (e) => {
      const eventType = e?.detail?.type;
      if (
        eventType === "student_change" ||
        eventType === "module_change" ||
        eventType === "settings_change" ||
        eventType === "attendance_change"
      ) {
        clearMarksCache(uid);
        fetchModules({ force: true });
        if (selectedModuleId) {
          loadModuleData(selectedModuleId, {
            force: true,
            silent: true,
            preserveAssessmentId: activeAssessmentId || null,
            keepEditor: dirtyIds.size > 0 || (isSheetVisible && !activeAssessmentId),
          });
        }
      }
    };
    window.addEventListener("GSN_db_change", handleDbChange);
    return () => window.removeEventListener("GSN_db_change", handleDbChange);
  }, [uid, selectedModuleId, activeAssessmentId, dirtyIds, isSheetVisible, fetchModules, loadModuleData]);

  const handleModuleChange = (id) => {
    setSelectedModuleId(id);
    setActiveAssessmentId("");
    setScoreInputs({});
    setDisciplineEdits({});
    setDirtyIds(new Set());
    setJustSavedAssessment(null);
    setIsSheetVisible(false);
    setSearchParams({ moduleId: id });
  };

  const handleSelectAssessmentType = (nextType) => {
    const meta = getTypeMeta(nextType);
    setAssessmentType(meta.key);
    setJustSavedAssessment(null);
    if (!activeAssessmentId) {
      setAssessmentTitle(buildSuggestedTitle(meta.key, assessments));
      setMaxMarks(meta.defaultMax);
    }
  };

  const handleStartNewAssessment = (typeKey = assessmentType) => {
    const meta = getTypeMeta(typeKey);
    setModalForm({
      moduleId: selectedModuleId || modules[0]?.id || "",
      type: meta.key,
      title: buildSuggestedTitle(meta.key, assessments),
      maxMarks: meta.defaultMax,
      date: new Date().toISOString().slice(0, 10),
    });
    setIsNewModalOpen(true);
  };

  const handleConfirmInlineSetup = () => {
    if (!selectedModuleId) {
      toast.error("Please select a class first.");
      return;
    }
    const cleanMax = Number(maxMarks);
    if (!Number.isFinite(cleanMax) || cleanMax <= 0 || cleanMax > 1000) {
      toast.error("Please enter valid maximum marks between 1 and 1000.");
      return;
    }
    setJustSavedAssessment(null);
    setIsSheetVisible(true);
    toast.success(
      `Ready to enter ${assessmentTitle || getTypeMeta(assessmentType).label} (/${cleanMax}) marks for ${activeModuleObj?.code || "class"}.`
    );
  };

  const handleCreateFromModal = (e) => {
    e.preventDefault();
    const targetModId = modalForm.moduleId || selectedModuleId;
    if (!targetModId) {
      toast.error("Please select a class.");
      return;
    }
    const cleanMax = Number(modalForm.maxMarks);
    if (!Number.isFinite(cleanMax) || cleanMax <= 0 || cleanMax > 1000) {
      toast.error("Please enter valid maximum marks between 1 and 1000.");
      return;
    }

    const switchingClass = targetModId !== selectedModuleId;
    setActiveAssessmentId("");
    setAssessmentType(modalForm.type);
    setAssessmentTitle(
      String(modalForm.title || "").trim() || buildSuggestedTitle(modalForm.type, switchingClass ? [] : assessments)
    );
    setMaxMarks(cleanMax);
    setAssessmentDate(modalForm.date || new Date().toISOString().slice(0, 10));
    setScoreInputs({});
    setDisciplineEdits({});
    setDirtyIds(new Set());
    setJustSavedAssessment(null);
    setIsSheetVisible(true);
    setIsNewModalOpen(false);

    if (switchingClass) {
      skipAutoResetRef.current = true;
      setSelectedModuleId(targetModId);
      setSearchParams({ moduleId: targetModId });
    }
    toast.success(`Opened marks sheet for ${modalForm.title || getTypeMeta(modalForm.type).label} (/${cleanMax}).`);
  };

  const parsedMaxMarks = useMemo(() => {
    const n = Number(maxMarks);
    return Number.isFinite(n) && n > 0 ? n : 1;
  }, [maxMarks]);

  const handleScoreChange = (stuId, rawVal) => {
    if (rawVal === "") {
      setScoreInputs((prev) => {
        const next = { ...prev };
        delete next[stuId];
        return next;
      });
      setDirtyIds((prev) => new Set(prev).add(stuId));
      return;
    }
    const parsed = Number(rawVal);
    if (Number.isNaN(parsed)) return;
    const clamped = Math.min(parsedMaxMarks, Math.max(0, parsed));
    setScoreInputs((prev) => ({ ...prev, [stuId]: String(clamped) }));
    setDirtyIds((prev) => new Set(prev).add(stuId));
  };

  const handleDisciplineChange = (stuId, val) => {
    setDisciplineEdits((prev) => ({ ...prev, [stuId]: val }));
    setStudents((prev) => prev.map((s) => (s.id === stuId ? { ...s, discipline: val } : s)));
    setDirtyIds((prev) => new Set(prev).add(stuId));
  };

  const handleSaveAssessment = async () => {
    if (!selectedModuleId || students.length === 0) {
      toast.info("Select a class with enrolled students first.");
      return;
    }
    const cleanMax = Number(maxMarks);
    if (!Number.isFinite(cleanMax) || cleanMax <= 0 || cleanMax > 1000) {
      toast.error("Please enter valid maximum marks between 1 and 1000.");
      return;
    }
    const scoresToSave = {};
    Object.entries(scoreInputs).forEach(([sid, val]) => {
      if (val !== "" && val !== null && val !== undefined) {
        const n = Number(val);
        if (Number.isFinite(n)) {
          scoresToSave[sid] = Math.min(cleanMax, Math.max(0, n));
        }
      }
    });

    if (Object.keys(scoresToSave).length === 0 && Object.keys(disciplineEdits).length === 0) {
      toast.info("Enter at least one student mark before saving.");
      return;
    }

    setSaving(true);
    const toastId = toast.loading(
      `Saving ${assessmentTitle || getTypeMeta(assessmentType).label} (/${cleanMax})...`
    );

    try {
      const res = await marksAPI.saveAssessment({
        id: activeAssessmentId || undefined,
        moduleId: selectedModuleId,
        type: assessmentType,
        title: assessmentTitle.trim() || buildSuggestedTitle(assessmentType, assessments),
        maxMarks: cleanMax,
        date: assessmentDate,
        scores: scoresToSave,
        disciplineMap: disciplineEdits,
      });

      if (res?.success) {
        clearMarksCache(uid, selectedModuleId);
        toast.success(res.message || "Marks saved successfully.", { id: toastId });
        setDisciplineEdits({});
        setDirtyIds(new Set());
        setJustSavedAssessment(res.assessment || null);
        await loadModuleData(selectedModuleId, {
          force: true,
          silent: true,
          preserveAssessmentId: res.assessment?.id || null,
        });
      }
    } catch (err) {
      toast.error(err?.message || "Failed to save assessment marks.", { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAssessment = async (assId, title) => {
    if (!assId) return;
    if (!window.confirm(`Delete "${title}" marks and recalculate class averages?`)) return;
    setDeletingId(assId);
    try {
      const res = await marksAPI.deleteAssessment(assId);
      if (res?.success) {
        clearMarksCache(uid, selectedModuleId);
        toast.success(res.message || "Assessment removed.");
        if (activeAssessmentId === assId) {
          loadIntoEditor(null, assessmentType, assessments.filter((a) => a.id !== assId));
        }
        await loadModuleData(selectedModuleId, { force: true, silent: true });
      }
    } catch (err) {
      toast.error(err?.message || "Failed to delete assessment.");
    } finally {
      setDeletingId(null);
    }
  };

  const getStudentActivePct = useCallback(
    (stuId) => {
      const val = scoreInputs[stuId];
      if (val === undefined || val === null || val === "") return null;
      const n = Number(val);
      if (!Number.isFinite(n)) return null;
      return Math.round((Math.min(parsedMaxMarks, Math.max(0, n)) / parsedMaxMarks) * 100);
    },
    [scoreInputs, parsedMaxMarks]
  );

  const getRiskStatus = useCallback(
    (s) => {
      const activePct = getStudentActivePct(s.id);
      const pct = activePct !== null ? activePct : Number(s.avgGrade ?? 0);
      const gpaLimit = thresholds?.gpaWarningLimit ?? 50;
      const attLimit = thresholds?.attendanceLimit ?? 80;

      if (activePct === null && s.marksRecorded === false && s.attendanceRecorded === false) {
        return { status: s.riskLevel || "Low", color: "text-emerald-600 dark:text-emerald-400" };
      }
      if ((s.marksRecorded !== false || activePct !== null) && pct < gpaLimit) {
        return { status: "High", color: "text-red-600 dark:text-red-400" };
      }
      if ((s.attendanceRecorded !== false && Number(s.attendance) < attLimit) || s.discipline === "Poor") {
        return { status: "High", color: "text-red-600 dark:text-red-400" };
      }
      if (
        s.discipline === "Fair" ||
        ((s.marksRecorded !== false || activePct !== null) && pct < gpaLimit + 10) ||
        (s.attendanceRecorded !== false && Number(s.attendance) < attLimit + 10)
      ) {
        return { status: "Medium", color: "text-amber-600 dark:text-amber-400" };
      }
      return { status: "Low", color: "text-emerald-600 dark:text-emerald-400" };
    },
    [getStudentActivePct, thresholds]
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.name?.toLowerCase().includes(q) ||
        s.regNo?.toLowerCase().includes(q) ||
        s.email?.toLowerCase().includes(q)
    );
  }, [students, search]);

  const stats = useMemo(() => {
    const count = students.length;
    if (count === 0) {
      return { classAvg: 0, highest: 0, failing: 0, gradedCount: 0, total: 0 };
    }
    const gpaLimit = thresholds?.gpaWarningLimit ?? 50;
    const activePercentages = students
      .map((s) => getStudentActivePct(s.id))
      .filter((v) => v !== null);

    if (activePercentages.length > 0) {
      const classAvg = Math.round(
        activePercentages.reduce((acc, p) => acc + p, 0) / activePercentages.length
      );
      const highest = Math.max(...activePercentages);
      const failing = activePercentages.filter((p) => p < gpaLimit).length;
      return { classAvg, highest, failing, gradedCount: activePercentages.length, total: count };
    }

    const recordedOverall = students.filter((s) => s.marksRecorded !== false).map((s) => Number(s.avgGrade || 0));
    if (recordedOverall.length === 0) {
      return { classAvg: 0, highest: 0, failing: 0, gradedCount: 0, total: count };
    }
    return {
      classAvg: Math.round(recordedOverall.reduce((a, p) => a + p, 0) / recordedOverall.length),
      highest: Math.max(...recordedOverall),
      failing: recordedOverall.filter((p) => p < gpaLimit).length,
      gradedCount: recordedOverall.length,
      total: count,
    };
  }, [students, thresholds, getStudentActivePct]);

  const handleExportCsv = () => {
    if (filteredStudents.length === 0) {
      toast.error("No student records to export");
      return;
    }
    const headers = [
      "Reg No",
      "Student Name",
      `${assessmentTitle || getTypeMeta(assessmentType).label} (/${parsedMaxMarks})`,
      "Assessment %",
      "Overall Subject %",
      "Attendance %",
      "Discipline",
      "Risk Status",
    ];
    const escapeCell = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const rows = filteredStudents.map((s) => {
      const score = scoreInputs[s.id] ?? "";
      const activePct = getStudentActivePct(s.id);
      const risk = getRiskStatus(s).status;
      return [
        s.regNo || s.id,
        s.name,
        score,
        activePct !== null ? `${activePct}%` : "Not graded",
        s.marksRecorded !== false ? `${s.avgGrade}%` : "Not recorded",
        s.attendanceRecorded !== false ? `${s.attendance}%` : "Not recorded",
        s.discipline || "Excellent",
        risk,
      ]
        .map(escapeCell)
        .join(",");
    });

    const csv = [headers.map(escapeCell).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${activeModuleObj?.code || "class"}-${(assessmentTitle || assessmentType).toLowerCase().replace(/\s+/g, "-")}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredStudents.length} marks rows to CSV`);
  };

  const handlePrintMarksSheet = (overrideAss = null) => {
    const targetAss = overrideAss && overrideAss.id ? overrideAss : null;
    const printType = targetAss?.type || assessmentType;
    const printTitle = targetAss?.title || assessmentTitle || getTypeMeta(printType).label;
    const printMax = targetAss ? Number(targetAss.maxMarks || parsedMaxMarks) : parsedMaxMarks;
    const printDate = targetAss?.date || assessmentDate;
    const printScores = targetAss ? targetAss.scores || {} : scoreInputs;
    const targetRows = targetAss ? students : filteredStudents;

    if (targetRows.length === 0) {
      toast.error("No students available to print.");
      return;
    }

    const typeLabel = getTypeMeta(printType).label;
    const gradedVals = [];
    const rowsHtml = targetRows
      .map((s, idx) => {
        const raw = printScores[s.id];
        const hasScore = raw !== undefined && raw !== null && raw !== "";
        const numScore = hasScore ? Number(raw) : null;
        const pct =
          numScore !== null && Number.isFinite(numScore) && printMax > 0
            ? Math.round((Math.min(printMax, Math.max(0, numScore)) / printMax) * 100)
            : null;
        if (pct !== null) gradedVals.push(pct);
        return `
          <tr>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${idx + 1}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-family:monospace;">${escapeHtml(s.regNo || s.id)}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-weight:600;">${escapeHtml(s.name)}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:center;font-weight:700;">${hasScore ? `${escapeHtml(raw)} / ${printMax}` : "—"}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:center;">${pct !== null ? `${pct}%` : "—"}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:center;">${s.marksRecorded !== false ? `${s.avgGrade}%` : "—"}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:center;">${escapeHtml(s.discipline || "Excellent")}</td>
          </tr>`;
      })
      .join("");

    const printAvg =
      gradedVals.length > 0 ? Math.round(gradedVals.reduce((a, b) => a + b, 0) / gradedVals.length) : 0;
    const printHigh = gradedVals.length > 0 ? Math.max(...gradedVals) : 0;
    const printBelow = gradedVals.filter((p) => p < (thresholds?.gpaWarningLimit ?? 50)).length;

    const html = `
      <!doctype html>
      <html>
        <head>
          <title>${escapeHtml(activeModuleObj?.code || "Class")} — ${escapeHtml(printTitle)}</title>
          <style>@page { size: A4 portrait; margin: 14mm; } body { font-family: Arial, sans-serif; color: #0f172a; margin: 0; }</style>
        </head>
        <body>
          <div style="border-bottom:2px solid #1e3a8a;padding-bottom:10px;margin-bottom:14px;">
            <h1 style="margin:0;color:#1e3a8a;font-size:19px;">G.S. NYAGATARE — Student Marks Report</h1>
            <p style="margin:4px 0 0 0;font-size:12px;color:#334155;">
              <strong>Class:</strong> ${escapeHtml(activeModuleObj?.code || "")} — ${escapeHtml(activeModuleObj?.name || "")} (${escapeHtml(activeModuleObj?.level || "")}) &bull;
              <strong>Assessment:</strong> ${escapeHtml(printTitle)} (${escapeHtml(typeLabel)}) &bull;
              <strong>Max Marks:</strong> /${printMax} &bull;
              <strong>Date:</strong> ${escapeHtml(printDate)} &bull;
              <strong>Teacher:</strong> ${escapeHtml(activeModuleObj?.teacherName || user?.name || "")}
            </p>
          </div>
          <p style="margin:0 0 12px 0;font-size:11px;color:#475569;">
            Graded Students: ${gradedVals.length} / ${targetRows.length} &bull; Class Average: ${gradedVals.length ? `${printAvg}%` : "—"} &bull; Highest Score: ${gradedVals.length ? `${printHigh}%` : "—"} &bull; Below ${thresholds?.gpaWarningLimit ?? 50}%: ${printBelow}
          </p>
          <table style="width:100%;border-collapse:collapse;font-size:11px;">
            <thead>
              <tr style="background:#f1f5f9;text-align:left;">
                <th style="padding:7px 8px;border-bottom:2px solid #cbd5e1;">#</th>
                <th style="padding:7px 8px;border-bottom:2px solid #cbd5e1;">Reg No</th>
                <th style="padding:7px 8px;border-bottom:2px solid #cbd5e1;">Student Name</th>
                <th style="padding:7px 8px;border-bottom:2px solid #cbd5e1;text-align:center;">Marks (/${printMax})</th>
                <th style="padding:7px 8px;border-bottom:2px solid #cbd5e1;text-align:center;">%</th>
                <th style="padding:7px 8px;border-bottom:2px solid #cbd5e1;text-align:center;">Overall %</th>
                <th style="padding:7px 8px;border-bottom:2px solid #cbd5e1;text-align:center;">Conduct</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <div style="margin-top:24px;display:flex;justify-content:space-between;font-size:11px;color:#334155;">
            <div>Subject Teacher Signature: _______________________</div>
            <div>Head Teacher Approval: _______________________</div>
          </div>
        </body>
      </html>`;

    printHtmlViaIframe(html);
  };

  const passMarkPct = thresholds?.gpaWarningLimit ?? 50;
  const highPerfPct = Math.min(95, passMarkPct + 25);

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header & Class Picker */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Assessment &amp; Marks Entry
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                isConnected
                  ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                  : "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
              }`}
              title={isConnected ? "Socket.io connected" : "Socket.io disconnected"}
            >
              {isConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {isConnected ? "Live Sync" : "Offline"}
            </span>
          </div>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Select a class, choose assessment type (Quiz, Test, Mid Term, Final Exam), set maximum marks, and record learner scores for{" "}
            {activeModuleObj ? (
              <span className="font-semibold text-blue-600 dark:text-blue-400">
                {activeModuleObj.code} — {activeModuleObj.name}
              </span>
            ) : (
              "your assigned class"
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-900 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <GraduationCap className="w-4 h-4 text-slate-400 ml-2" />
            <select
              aria-label="Select class"
              value={selectedModuleId}
              onChange={(e) => handleModuleChange(e.target.value)}
              disabled={modules.length === 0}
              className="bg-transparent text-sm font-semibold text-slate-800 dark:text-slate-200 pr-4 py-1 outline-none cursor-pointer disabled:opacity-50"
            >
              {modules.length === 0 ? (
                <option value="">No classes assigned</option>
              ) : (
                modules.map((m) => (
                  <option key={m.id} value={m.id} className="dark:bg-slate-800">
                    {m.code} — {m.name} ({m.level})
                  </option>
                ))
              )}
            </select>
          </div>

          <button
            type="button"
            onClick={() => handlePrintMarksSheet()}
            disabled={students.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print PDF
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredStudents.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>
      </div>

      {loading ? (
        <MarksSkeleton />
      ) : modules.length === 0 ? (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 p-12 text-center shadow-sm">
          <BookOpen className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-800 dark:text-white">
            No Classes Assigned
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 mb-4">
            Create or select a class in My Classes before entering student marks.
          </p>
          <Link
            to="/teacher/my-classes"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
          >
            Go to My Classes
          </Link>
        </div>
      ) : (
        <>
          {/* Assessment Setup Card: Choose Type (Quiz, Test, Mid Term, Final Exam) + Custom Max Marks */}
          <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-700 pb-3">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-blue-600" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    {activeAssessmentId ? `Editing Assessment: ${assessmentTitle}` : "New Assessment Setup"}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Choose Quiz, Test, Mid Term, or Final Exam and set the maximum marks students worked out of.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {assessments.length > 0 && (
                  <select
                    aria-label="Load existing assessment"
                    value={activeAssessmentId}
                    onChange={(e) => {
                      const chosenId = e.target.value;
                      if (!chosenId) {
                        handleStartNewAssessment(assessmentType);
                      } else {
                        const found = assessments.find((a) => a.id === chosenId);
                        if (found) loadIntoEditor(found);
                      }
                    }}
                    className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    <option value="">+ New Unsaved Assessment</option>
                    {assessments.map((a) => (
                      <option key={a.id} value={a.id}>
                        [{getTypeMeta(a.type).label}] {a.title} (/{a.maxMarks}) — {a.date}
                        {a.termLabel ? ` • ${a.termLabel}` : ""}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => handleStartNewAssessment(assessmentType)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 text-xs font-bold text-white shadow-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Assessment
                </button>
              </div>
            </div>

            {/* Assessment Type Selector Pills */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 mr-1">
                Assessment Type:
              </span>
              {ASSESSMENT_TYPES.map((t) => {
                const selected = assessmentType === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => handleSelectAssessmentType(t.key)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      selected
                        ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                        : "bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400"
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Title, Maximum Marks, and Date */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Assessment Title
                </label>
                <input
                  type="text"
                  value={assessmentTitle}
                  onChange={(e) => setAssessmentTitle(e.target.value)}
                  placeholder="e.g. Quiz 1, Mid-Term Physics"
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Maximum Marks (Subject Out Of) *
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    step="1"
                    value={maxMarks}
                    onChange={(e) => setMaxMarks(e.target.value)}
                    className="w-full h-10 rounded-xl border border-blue-300 dark:border-blue-700 bg-blue-50/40 dark:bg-slate-900 px-3 pr-14 text-sm font-extrabold font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                    marks
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Assessment Date
                </label>
                <input
                  type="date"
                  value={assessmentDate}
                  onChange={(e) => setAssessmentDate(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-700">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Class: <strong className="text-slate-800 dark:text-slate-200">{activeModuleObj?.code}</strong> &bull;
                Type: <strong className="text-slate-800 dark:text-slate-200">{getTypeMeta(assessmentType).label}</strong> &bull;
                Out of: <strong className="text-blue-600">/{parsedMaxMarks} marks</strong>
              </span>
              <button
                type="button"
                onClick={handleConfirmInlineSetup}
                disabled={students.length === 0}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 text-xs font-bold text-white shadow-sm cursor-pointer"
              >
                {isSheetVisible ? "Update Marks Sheet Scale" : "Display Student Marks Sheet"}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {justSavedAssessment && (
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                    Marks Saved: {justSavedAssessment.title} ({getTypeMeta(justSavedAssessment.type).label} • /{justSavedAssessment.maxMarks})
                  </span>
                </div>
                <p className="text-xs text-emerald-800 dark:text-emerald-300">
                  {Object.keys(justSavedAssessment.scores || {}).length} student(s) recorded for {activeModuleObj?.code}. You can now print the formatted PDF marks sheet.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintMarksSheet(justSavedAssessment)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 text-xs font-bold text-white shadow-sm cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Print PDF Report
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-600/30 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => handleStartNewAssessment(assessmentType)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-600/30 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> New Assessment
                </button>
              </div>
            </div>
          )}

          <SupportList moduleId={selectedModuleId} />

          {/* Analytics Summary Bar */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-100 dark:border-slate-700 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {getTypeMeta(assessmentType).label} Average
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
                  {stats.gradedCount > 0 ? `${stats.classAvg}%` : "No marks"}
                </p>
              </div>
              <div className="w-10 h-10 rounded-full bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-100 dark:border-slate-700 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Highest Score
                </p>
                <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {stats.gradedCount > 0 ? `${stats.highest}%` : "—"}
                </p>
              </div>
              <div className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-900/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <Award className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-100 dark:border-slate-700 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Below {passMarkPct}% Threshold
                </p>
                <p className="text-2xl font-bold text-red-600 dark:text-red-400 mt-0.5">
                  {stats.failing} Students
                </p>
              </div>
              <div className="w-10 h-10 rounded-full bg-red-50 dark:bg-red-900/30 flex items-center justify-center text-red-600 dark:text-red-400">
                <AlertTriangle className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-100 dark:border-slate-700 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Graded / Enrolled
                </p>
                <p className="text-2xl font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                  {stats.gradedCount} / {stats.total}
                </p>
              </div>
              <div className="w-10 h-10 rounded-full bg-purple-50 dark:bg-purple-900/30 flex items-center justify-center text-purple-600 dark:text-purple-400">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>
          </div>

          {!isSheetVisible ? (
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-dashed border-blue-300 dark:border-blue-800 p-8 text-center space-y-3">
              <ClipboardList className="w-9 h-9 text-blue-600 mx-auto" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Confirm Class, Assessment Type &amp; Maximum Marks to Record Scores
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
                Class <strong>{activeModuleObj?.code}</strong> ({students.length} students) &bull; Selected{" "}
                <strong>{getTypeMeta(assessmentType).label}</strong> out of <strong>/{parsedMaxMarks} marks</strong>.
                Click below to display the marks recording sheet.
              </p>
              <button
                type="button"
                onClick={handleConfirmInlineSetup}
                disabled={students.length === 0}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 text-xs font-bold text-white shadow-sm cursor-pointer"
              >
                Display Student Marks Sheet
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search by student name, Reg No, or email..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Assessment:{" "}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {assessmentTitle || getTypeMeta(assessmentType).label}
                  </strong>
                </span>
                <span>•</span>
                <span>
                  Worked Out Of:{" "}
                  <strong className="text-blue-600 dark:text-blue-400">/{parsedMaxMarks}</strong>
                </span>
                {thresholds && (
                  <>
                    <span>•</span>
                    <span>
                      Pass:{" "}
                      <strong className="text-slate-700 dark:text-slate-300">
                        {thresholds.gpaWarningLimit}%
                      </strong>
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-700 text-xs uppercase text-slate-500 dark:text-slate-400 font-semibold">
                    <th className="py-3.5 px-6">Student</th>
                    <th className="py-3.5 px-4 text-center">
                      {assessmentTitle || getTypeMeta(assessmentType).label} Score (/{parsedMaxMarks})
                    </th>
                    <th className="py-3.5 px-4 text-center">Subject Overall %</th>
                    <th className="py-3.5 px-4 text-center">Discipline</th>
                    <th className="py-3.5 px-6 text-right">Risk Indicator</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 text-sm">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-10 text-center text-slate-500 dark:text-slate-400"
                      >
                        {students.length === 0
                          ? "No students enrolled in this class yet."
                          : "No students found matching your search."}
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((s) => {
                      const rawScore = scoreInputs[s.id] ?? "";
                      const activePct = getStudentActivePct(s.id);
                      const risk = getRiskStatus(s);
                      const isDirty = dirtyIds.has(s.id);

                      return (
                        <tr
                          key={s.id}
                          className={`transition-colors ${
                            isDirty
                              ? "bg-blue-50/40 dark:bg-blue-950/20"
                              : "hover:bg-slate-50/80 dark:hover:bg-slate-800/60"
                          }`}
                        >
                          <td className="py-3.5 px-6">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 text-white font-bold flex items-center justify-center text-xs shadow-sm">
                                {s.name
                                  ?.split(" ")
                                  .map((n) => n[0])
                                  .join("")
                                  .slice(0, 2) || "ST"}
                              </div>
                              <div>
                                <Link
                                  to={`/teacher/student-performance/${s.id}`}
                                  className="font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                                >
                                  {s.name}
                                </Link>
                                <div className="text-xs text-slate-400">
                                  {s.regNo ? `${s.regNo} • ` : ""}
                                  {s.attendanceRecorded !== false ? `${s.attendance}% Att.` : "No roll-call yet"}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <div className="inline-flex items-center gap-2">
                              <input
                                type="number"
                                min={0}
                                max={parsedMaxMarks}
                                step="0.5"
                                placeholder="—"
                                value={rawScore}
                                onChange={(e) => handleScoreChange(s.id, e.target.value)}
                                className="w-24 text-center py-1.5 px-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                              />
                              <span className="text-xs text-slate-400 font-mono">/ {parsedMaxMarks}</span>
                              {activePct !== null && (
                                <span
                                  className={`min-w-[44px] rounded-md px-1.5 py-0.5 text-xs font-bold ${
                                    activePct < passMarkPct
                                      ? "bg-red-500/10 text-red-600"
                                      : activePct >= highPerfPct
                                        ? "bg-emerald-500/10 text-emerald-600"
                                        : "bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                                  }`}
                                >
                                  {activePct}%
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            {s.marksRecorded !== false ? (
                              <div className="space-y-0.5">
                                <span
                                  className={`text-sm font-extrabold font-mono ${
                                    s.avgGrade < passMarkPct
                                      ? "text-red-600 dark:text-red-400"
                                      : s.avgGrade >= highPerfPct
                                        ? "text-emerald-600 dark:text-emerald-400"
                                        : "text-slate-900 dark:text-white"
                                  }`}
                                >
                                  {s.avgGrade}%
                                </span>
                                <span className="block text-[10px] text-slate-400 font-mono">
                                  CAT {s.cat ?? 0} • Exam {s.exam ?? 0}
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">Not recorded</span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <select
                              value={s.discipline || "Excellent"}
                              onChange={(e) => handleDisciplineChange(s.id, e.target.value)}
                              className={`text-xs font-semibold px-2.5 py-1.5 rounded-lg border outline-none cursor-pointer ${
                                s.discipline === "Poor"
                                  ? "bg-red-50 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800"
                                  : s.discipline === "Fair"
                                    ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800"
                                    : "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700"
                              }`}
                            >
                              <option value="Excellent">Excellent</option>
                              <option value="Good">Good</option>
                              <option value="Fair">Fair</option>
                              <option value="Poor">Poor</option>
                            </select>
                          </td>

                          <td className="py-3.5 px-6 text-right">
                            <span className={`inline-flex items-center gap-1.5 font-semibold text-xs ${risk.color}`}>
                              {risk.status === "High" && <AlertTriangle className="w-3.5 h-3.5" />}
                              {risk.status} Risk
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {dirtyIds.size > 0
                  ? `${dirtyIds.size} learner score(s) edited • Saving updates subject averages & sends parent alerts if below ${passMarkPct}%.`
                  : "Enter Quiz, Test, Mid Term, or Final Exam marks and save to update class performance automatically."}
              </div>
              <button
                type="button"
                onClick={handleSaveAssessment}
                disabled={saving || students.length === 0}
                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-2.5 px-6 rounded-xl shadow-md shadow-blue-500/20 transition-all cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {saving
                  ? "Saving..."
                  : activeAssessmentId
                    ? `Update ${assessmentTitle || getTypeMeta(assessmentType).label}`
                    : `Save ${assessmentTitle || getTypeMeta(assessmentType).label} (/${parsedMaxMarks})`}
              </button>
            </div>
          </div>
          )}

          {/* Saved Assessments Ledger */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-700 pb-3">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Saved Assessments in {activeModuleObj?.code || "Class"} ({assessments.length})
                </h2>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Click any saved Quiz, Test, Mid Term, or Final Exam to view or update marks
              </span>
            </div>

            {assessments.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                No Quiz, Test, Mid-Term, or Final Exam records saved yet for {activeModuleObj?.code || "this class"}. Enter marks above and save!
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900/40 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-100 dark:border-slate-700">
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Title</th>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3 text-center">Max Marks</th>
                      <th className="py-2.5 px-3 text-center">Graded</th>
                      <th className="py-2.5 px-3 text-center">Class Avg</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                    {assessments.map((ass) => {
                      const meta = getTypeMeta(ass.type);
                      const vals = Object.values(ass.scores || {})
                        .map(Number)
                        .filter((n) => Number.isFinite(n));
                      const avgPct =
                        vals.length > 0 && Number(ass.maxMarks) > 0
                          ? Math.round(
                              (vals.reduce((s, n) => s + n, 0) / vals.length / Number(ass.maxMarks)) * 100
                            )
                          : null;
                      const isActive = activeAssessmentId === ass.id;
                      return (
                        <tr
                          key={ass.id}
                          className={isActive ? "bg-blue-50/50 dark:bg-blue-950/20" : "hover:bg-slate-50/70"}
                        >
                          <td className="py-2.5 px-3">
                            <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badge}`}>
                              {meta.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">{ass.title}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-500">
                            {ass.date}
                            {ass.termLabel && <div className="font-sans text-[10px]">{ass.termLabel}</div>}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                            / {ass.maxMarks}
                          </td>
                          <td className="py-2.5 px-3 text-center font-semibold">
                            {vals.length} / {students.length}
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold text-blue-600">
                            {avgPct !== null ? `${avgPct}%` : "—"}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1.5">
                            <button
                              type="button"
                              onClick={() => loadIntoEditor(ass)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-blue-600 hover:bg-blue-50 cursor-pointer"
                            >
                              <Edit2 className="w-3 h-3" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePrintMarksSheet(ass)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                              title="Print PDF report for this assessment"
                            >
                              <Printer className="w-3 h-3" /> PDF
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${ass.title}`}
                              disabled={deletingId === ass.id}
                              onClick={() => handleDeleteAssessment(ass.id, ass.title)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                            >
                              {deletingId === ass.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Trash2 className="w-3 h-3" />
                              )}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* New Assessment Setup Modal */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Create New Assessment Marks Sheet
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Choose class, assessment type, and maximum marks to display the marks table.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setIsNewModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateFromModal} className="space-y-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                  Class / Subject *
                </label>
                <select
                  value={modalForm.moduleId}
                  onChange={(e) => setModalForm((f) => ({ ...f, moduleId: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 font-semibold text-slate-900 dark:text-white"
                >
                  {modules.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} — {m.name} ({m.level})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1.5">
                  Assessment Type *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ASSESSMENT_TYPES.map((t) => {
                    const active = modalForm.type === t.key;
                    return (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() =>
                          setModalForm((f) => ({
                            ...f,
                            type: t.key,
                            title: buildSuggestedTitle(
                              t.key,
                              f.moduleId === selectedModuleId ? assessments : []
                            ),
                            maxMarks: t.defaultMax,
                          }))
                        }
                        className={`h-9 rounded-xl border font-bold transition-all cursor-pointer ${
                          active
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                    Assessment Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={modalForm.title}
                    onChange={(e) => setModalForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="e.g. Quiz 1"
                    className="h-10 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                    Maximum Marks *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={1000}
                    value={modalForm.maxMarks}
                    onChange={(e) => setModalForm((f) => ({ ...f, maxMarks: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-blue-300 dark:border-blue-700 bg-blue-50/40 dark:bg-slate-900 px-3 font-mono font-extrabold"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={modalForm.date}
                  onChange={(e) => setModalForm((f) => ({ ...f, date: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 font-semibold"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 px-4 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 font-bold text-white cursor-pointer"
                >
                  Display Marks Sheet <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
