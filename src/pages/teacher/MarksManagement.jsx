import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Award,
  BookOpen,
  Users,
  Save,
  FileSpreadsheet,
  ShieldAlert,
  Search,
  Smile,
  Meh,
  Frown,
  TrendingUp,
  Sparkles,
  Loader2
} from "lucide-react";
import { useModuleStore } from "@/stores/moduleStore";
import { studentAPI } from "@/lib/api";
import { toast } from "sonner";

export default function MarksManagement() {
  const [searchParams] = useSearchParams();
  const { modules, fetchModules } = useModuleStore();

  useEffect(() => {
    fetchModules();
  }, [fetchModules]);

  const [selectedModule, setSelectedModule] = useState("");
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  // Select module from URL query or first module automatically on load
  useEffect(() => {
    const requestedMod = searchParams.get("moduleId");
    if (modules.length > 0 && !selectedModule) {
      const matched = requestedMod && modules.some((m) => m.id === requestedMod);
      setSelectedModule(matched ? requestedMod : modules[0].id);
    }
  }, [modules, selectedModule, searchParams]);

  // Fetch student roster enrolled in the selected module
  const fetchStudentsForModule = async (modId) => {
    if (!modId) return;
    setLoading(true);
    try {
      const res = await studentAPI.getAll({ moduleId: modId });
      if (res?.success && res?.students) {
        setStudents(
          res.students.map((s) => ({
            id: s.id,
            name: s.name,
            email: s.email,
            cat: parseFloat(s.cat) || 0.00,
            exam: parseFloat(s.exam) || 0.00,
            discipline: s.discipline || "Good",
            attendanceRate: parseFloat(s.attendance) || 0.00,
          }))
        );
      }
    } catch (err) {
      toast.error("Failed to load module roster from database.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedModule) {
      fetchStudentsForModule(selectedModule);
    }
  }, [selectedModule]);

  // Connect to global socket-driven DB change events to implement pure real-time data sync without refresh
  useEffect(() => {
    const handleDbChange = (e) => {
      const event = e.detail;
      console.log("[MarksManagement] Real-time DB update intercepted:", event);
      if (selectedModule) {
        fetchStudentsForModule(selectedModule);
      }
    };
    window.addEventListener("GSN_db_change", handleDbChange);
    return () => window.removeEventListener("GSN_db_change", handleDbChange);
  }, [selectedModule]);

  const activeModuleObj = modules.find((m) => m.id === selectedModule) || {
    id: "m1",
    code: "CS-301",
    name: "Database Systems",
    maxCat: 40,
    maxExam: 60
  };

  const maxCat = activeModuleObj.maxCat || 40;
  const maxExam = activeModuleObj.maxExam || 60;
  const totalMaxPossible = maxCat + maxExam;

  const getDisciplineIcon = (level) => {
    switch (level) {
      case "Excellent": return <Smile className="h-4 w-4 text-[color:var(--risk-low)]" />;
      case "Good": return <Smile className="h-4 w-4 text-emerald-400" />;
      case "Fair": return <Meh className="h-4 w-4 text-[color:var(--risk-medium)]" />;
      case "Poor": return <Frown className="h-4 w-4 text-[color:var(--risk-high)]" />;
      default: return null;
    }
  };

  const getAIRisk = (cat, exam, attendance, discipline) => {
    const totalMark = cat + exam;
    const catPct = (cat / maxCat) * 100;
    const totalPct = (totalMark / totalMaxPossible) * 100;

    let score = 0;

    if (totalPct < 50 || catPct < 40) score += 40;
    else if (totalPct < 60) score += 20;

    if (attendance < 75) score += 40;
    else if (attendance < 85) score += 20;

    if (discipline === "Poor") score += 30;
    else if (discipline === "Fair") score += 15;

    if (score >= 50) return { level: "High", color: "text-[color:var(--risk-high)] bg-[color:var(--risk-high)]/10 border-[color:var(--risk-high)]/20" };
    if (score >= 25) return { level: "Medium", color: "text-[color:var(--risk-medium)] bg-[color:var(--risk-medium)]/10 border-[color:var(--risk-medium)]/20" };
    return { level: "Low", color: "text-[color:var(--risk-low)] bg-[color:var(--risk-low)]/10 border-[color:var(--risk-low)]/20" };
  };

  // Handlers for Marks Input
  const handleMarkChange = (studentId, field, val) => {
    const numVal = Math.max(0, parseFloat(val) || 0);
    const limit = field === "cat" ? maxCat : maxExam;
    const finalVal = Math.min(limit, numVal);

    setStudents((prev) =>
      prev.map((s) => s.id === studentId ? { ...s, [field]: finalVal } : s)
    );
  };

  const handleDisciplineChange = (studentId, val) => {
    setStudents((prev) =>
      prev.map((s) => s.id === studentId ? { ...s, discipline: val } : s)
    );
  };

  const handleSaveMarks = async () => {
    setSaving(true);
    const toastId = toast.loading("Saving and syncing student records...");
    try {
      const savePromises = students.map((s) =>
        studentAPI.update(s.id, {
          cat: s.cat,
          exam: s.exam,
          discipline: s.discipline,
          attendance: s.attendanceRate,
          avgGrade: s.cat + s.exam,
        })
      );

      await Promise.all(savePromises);
      toast.success("Continuous assessment & examination marks saved!");
      fetchStudentsForModule(selectedModule);
    } catch (err) {
      toast.error(err.message || "Failed to update academic records.", { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  // Filter students by search term
  const filteredStudents = students.filter((s) =>
    s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Upper Navigation Header */}
      <div className="flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Marks & Performance Registry</h1>
          <p className="text-sm text-muted-foreground">Manage and record students' continuous assessment marks, final exam grades, and discipline ratings.</p>
        </div>

        {/* Module Picker */}
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-primary" />
          <select
            value={selectedModule}
            onChange={(e) => setSelectedModule(e.target.value)}
            className="rounded-md border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground focus:border-primary focus:outline-none"
          >
            {modules.map((m) => (
              <option key={m.id} value={m.id}>{m.code} - {m.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Top statistics summary widget for the active module */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex items-center gap-4 rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground block">Class size</span>
            <span className="text-lg font-extrabold text-foreground">{students.length} Students</span>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground block">Class Avg Grade</span>
            <span className="text-lg font-extrabold text-foreground">
              {(() => {
                if (students.length === 0) return "0%";
                let total = 0;
                students.forEach(s => total += (s.cat + s.exam));
                const totalPct = (total / (students.length * totalMaxPossible)) * 100;
                return Math.round(totalPct || 0) + "%";
              })()}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-500">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground block">Course Code</span>
            <span className="text-lg font-extrabold text-foreground">{activeModuleObj.code}</span>
          </div>
        </div>
      </div>

      {/* Dynamic Grading Scale Configuration Display */}
      <div className="flex items-center gap-2 rounded-xl border border-primary/25 bg-primary/5 p-4 text-xs text-primary shadow-xs">
        <Sparkles className="h-4.5 w-4.5 shrink-0" />
        <div>
          <span className="font-bold block">Active Scale Limits Configured in Modules:</span>
          <span>Continuous Assessment Test (CAT) is graded out of <strong className="underline">{maxCat}</strong>. Final exam is graded out of <strong className="underline">{maxExam}</strong>. Overall total is out of <strong>{totalMaxPossible}</strong>.</span>
        </div>
      </div>

      {/* SEARCH BAR */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          placeholder="Filter students by name or email..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full rounded-md border border-border bg-card py-2 pl-9 pr-4 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
        />
      </div>

      {/* MARKS & DISCIPLINE REGISTRY TABLE */}
      <div className="space-y-4">
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border text-sm">
              <thead className="bg-muted/40">
                <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="px-5 py-3.5 font-semibold">Student</th>
                  <th className="px-5 py-3.5 text-center font-semibold w-28">CAT (Max {maxCat})</th>
                  <th className="px-5 py-3.5 text-center font-semibold w-28">Exam (Max {maxExam})</th>
                  <th className="px-5 py-3.5 text-center font-semibold w-20">Total ({totalMaxPossible})</th>
                  <th className="px-5 py-3.5 text-center font-semibold w-36">Discipline Status</th>
                  <th className="px-5 py-3.5 text-center font-semibold w-24">Attendance</th>
                  <th className="px-5 py-3.5 text-center font-semibold w-28">AI Predict Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="px-5 py-8 text-center text-muted-foreground">
                      No students found matching your search.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((s) => {
                    const totalMark = s.cat + s.exam;
                    const risk = getAIRisk(s.cat, s.exam, s.attendanceRate, s.discipline);

                    return (
                      <tr key={s.id} className="hover:bg-accent/10 transition-colors">
                        <td className="px-5 py-3.5">
                          <span className="font-semibold text-foreground block leading-tight">{s.name}</span>
                          <span className="text-[10px] text-muted-foreground block font-mono">{s.email}</span>
                        </td>

                        {/* CAT Input with dynamic maximum scaling */}
                        <td className="px-5 py-3.5 text-center">
                          <div className="inline-flex items-center gap-1.5 border border-border rounded-md px-2 py-1 bg-background focus-within:border-primary">
                            <input
                              type="number"
                              min="0"
                              max={maxCat}
                              value={s.cat}
                              onChange={(e) => handleMarkChange(s.id, "cat", e.target.value)}
                              className="w-10 text-center text-xs font-bold bg-transparent outline-none text-foreground border-none p-0 focus:ring-0"
                            />
                            <span className="text-[10px] text-muted-foreground font-mono">/{maxCat}</span>
                          </div>
                        </td>

                        {/* Exam Input with dynamic maximum scaling */}
                        <td className="px-5 py-3.5 text-center">
                          <div className="inline-flex items-center gap-1.5 border border-border rounded-md px-2 py-1 bg-background focus-within:border-primary">
                            <input
                              type="number"
                              min="0"
                              max={maxExam}
                              value={s.exam}
                              onChange={(e) => handleMarkChange(s.id, "exam", e.target.value)}
                              className="w-10 text-center text-xs font-bold bg-transparent outline-none text-foreground border-none p-0 focus:ring-0"
                            />
                            <span className="text-[10px] text-muted-foreground font-mono">/{maxExam}</span>
                          </div>
                        </td>

                        {/* Dynamic Total */}
                        <td className="px-5 py-3.5 text-center">
                          <span className={`text-sm font-extrabold ${(totalMark / totalMaxPossible) < 0.50 ? "text-[color:var(--risk-high)]" : "text-foreground"
                            }`}>
                            {totalMark}
                          </span>
                        </td>

                        {/* Discipline Selector */}
                        <td className="px-5 py-3.5 text-center">
                          <div className="inline-flex items-center gap-2">
                            {getDisciplineIcon(s.discipline)}
                            <select
                              value={s.discipline}
                              onChange={(e) => handleDisciplineChange(s.id, e.target.value)}
                              className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground focus:border-primary focus:outline-none"
                            >
                              <option value="Excellent">Excellent</option>
                              <option value="Good">Good</option>
                              <option value="Fair">Fair</option>
                              <option value="Poor">Poor</option>
                            </select>
                          </div>
                        </td>

                        {/* Overall Attendance Stat */}
                        <td className="px-5 py-3.5 text-center font-bold">
                          <span className={
                            s.attendanceRate < 75
                              ? "text-[color:var(--risk-high)]"
                              : s.attendanceRate < 85
                                ? "text-[color:var(--risk-medium)]"
                                : "text-[color:var(--risk-low)]"
                          }>
                            {s.attendanceRate}%
                          </span>
                        </td>

                        {/* AI Generated Risk Badge */}
                        <td className="px-5 py-3.5 text-center">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase border ${risk.color}`}>
                            {risk.level === "High" && <ShieldAlert className="h-3 w-3" />}
                            {risk.level}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Footer Control Save */}
          <div className="p-4 bg-muted/20 border-t border-border flex items-center justify-between">
            <span className="text-[10px] text-muted-foreground font-semibold">Changes immediately trigger G.S NYAGATARE Early Warning predictive analyses.</span>
            <button
              onClick={handleSaveMarks}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded bg-primary px-4 text-xs font-bold text-primary-foreground hover:bg-primary/95 cursor-pointer shadow-sm transition-transform active:scale-95"
            >
              <Save className="h-4 w-4" /> Save Academic Records
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
