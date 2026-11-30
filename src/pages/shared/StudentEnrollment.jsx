import { useState } from "react";
import { 
  GraduationCap, 
  Search, 
  CheckCircle2, 
  AlertCircle, 
  BookOpen, 
  ArrowRight, 
  User, 
  BookmarkCheck, 
  RefreshCw,
  Sparkles
} from "lucide-react";
import { toast } from "sonner";
import gsnLogo from "@/public/gsnLogo.png";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

export default function StudentEnrollment() {
  const [regNo, setRegNo] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [student, setStudent] = useState(null);
  const [availableModules, setAvailableModules] = useState([]);
  const [selectedModuleIds, setSelectedModuleIds] = useState([]);
  const [successState, setSuccessState] = useState(false);

  // Verify student profile and fetch year-level matching modules
  const handleVerify = async (e) => {
    e.preventDefault();
    if (!regNo.trim()) {
      toast.error("Please enter a valid Registration Number or Student ID.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/students/verify-enrollment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regNo: regNo.trim() }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Verification failed. Student profile not found.");
      }

      setStudent(data.student);
      setAvailableModules(data.modules);
      setSelectedModuleIds(data.enrolledModuleIds || []);
      toast.success(`Welcome back, ${data.student.name}!`);
    } catch (err) {
      toast.error(err.message || "Invalid Student Registration Number.");
      setStudent(null);
    } finally {
      setLoading(false);
    }
  };

  // Toggle selection of a course
  const toggleModule = (id) => {
    setSelectedModuleIds((prev) =>
      prev.includes(id) ? prev.filter((mId) => mId !== id) : [...prev, id]
    );
  };

  // Select all eligible year-level courses
  const selectAllModules = () => {
    setSelectedModuleIds(availableModules.map((m) => m.id));
    toast.info("Selected all available courses for your Year level.");
  };

  // Clear selections
  const clearSelections = () => {
    setSelectedModuleIds([]);
  };

  // Submit enrollment selections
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

      setSuccessState(true);
      toast.success("Self-Enrollment completed successfully!");
    } catch (err) {
      toast.error(err.message || "Self-Enrollment submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  // Reset page for another student
  const handleReset = () => {
    setRegNo("");
    setStudent(null);
    setAvailableModules([]);
    setSelectedModuleIds([]);
    setSuccessState(false);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 flex items-center justify-center p-4 relative overflow-hidden font-sans">
      {/* Decorative gradient glowing spheres */}
      <div className="absolute top-[-20%] left-[-10%] w-[500px] h-[500px] rounded-full bg-indigo-900/20 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-10%] w-[500px] h-[500px] rounded-full bg-primary/10 blur-[120px] pointer-events-none" />

      <div className="w-full max-w-2xl bg-slate-900/60 backdrop-blur-xl border border-slate-800 rounded-2xl shadow-2xl p-6 md:p-8 relative z-10 transition-all duration-300">
        
        {/* Brand Header */}
        <div className="flex items-center gap-3 mb-6 pb-6 border-b border-slate-800">
          <img
            src={gsnLogo}
            alt="G.S NYAGATARE Logo"
            className="h-11 w-11 rounded-xl bg-white p-1 object-contain"
          />
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">G.S NYAGATARE Enrollment</h1>
            <p className="text-xs text-slate-400">Enhancing Parental Involvement — NYAGATARE District</p>
          </div>
        </div>

        {/* Success Roster Registration Screen */}
        {successState ? (
          <div className="text-center py-10 space-y-6 animate-in fade-in zoom-in duration-300">
            <div className="mx-auto h-16 w-16 bg-emerald-500/10 text-emerald-500 rounded-full flex items-center justify-center">
              <CheckCircle2 className="h-10 w-10 animate-bounce" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-bold text-foreground">Self-Enrollment Completed!</h2>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Congratulations, <span className="text-primary font-bold">{student.name}</span>. Your courses have been successfully registered under <span className="font-semibold text-slate-200">{student.level}</span>.
              </p>
            </div>

            <div className="max-w-md mx-auto bg-slate-950/50 rounded-xl p-4 border border-slate-800 text-left space-y-3">
              <span className="text-[10px] font-bold uppercase text-primary block">Active Registered Modules</span>
              <div className="divide-y divide-slate-800/50">
                {availableModules
                  .filter((m) => selectedModuleIds.includes(m.id))
                  .map((m) => (
                    <div key={m.id} className="py-2 flex justify-between items-center text-xs">
                      <span className="font-semibold text-slate-200">{m.code} - {m.name}</span>
                      <span className="text-[10px] text-slate-400 italic">Taught by {m.teacherName}</span>
                    </div>
                  ))}
              </div>
            </div>

            <div className="pt-4">
              <button
                onClick={handleReset}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded bg-primary px-6 text-xs font-bold text-primary-foreground hover:bg-primary/90 transition-all cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" /> Enroll Another Student
              </button>
            </div>
          </div>
        ) : !student ? (
          /* Step 1: Verification Form */
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="space-y-2">
              <h2 className="text-lg font-bold text-foreground">Student Verification</h2>
              <p className="text-xs text-slate-400">
                Please enter your Student ID or Registration Number to verify your academic record and view eligible modules for self-enrollment.
              </p>
            </div>

            <form onSubmit={handleVerify} className="space-y-4">
              <div className="relative">
                <Search className="absolute left-3 top-3 h-5 w-5 text-slate-500" />
                <input
                  type="text"
                  required
                  placeholder="e.g. REG/2026/001 or stud-1"
                  value={regNo}
                  onChange={(e) => setRegNo(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950/80 py-3 pl-10 pr-4 text-sm text-slate-50 placeholder:text-slate-500 focus:border-primary focus:outline-none transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex h-11 items-center justify-center gap-2 rounded bg-primary px-4 text-xs font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer transition-all shadow-lg shadow-primary/10"
              >
                {loading ? (
                  <span className="flex items-center gap-1">
                    <RefreshCw className="h-4 w-4 animate-spin" /> Verifying Academic Record...
                  </span>
                ) : (
                  <span className="flex items-center gap-1">
                    Verify Profile <ArrowRight className="h-4 w-4" />
                  </span>
                )}
              </button>
            </form>

            <div className="flex gap-2.5 items-start p-3.5 bg-slate-950/30 rounded-xl border border-slate-800/50 text-[11px] text-slate-400">
              <AlertCircle className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <span>
                If you have not been registered yet, please reach out to your School Administrator (Head Teacher) to verify your student credentials.
              </span>
            </div>
          </div>
        ) : (
          /* Step 2: Course Selection Grid */
          <div className="space-y-6 animate-in fade-in duration-300">
            {/* Student mini banner */}
            <div className="p-4 bg-slate-950/80 rounded-xl border border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 bg-primary/10 text-primary rounded-full flex items-center justify-center">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-100">{student.name}</h3>
                  <span className="text-[10px] text-slate-400">{student.email}</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[9px] font-extrabold bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 rounded-full uppercase">
                  {student.level}
                </span>
                <span className="text-[9px] font-extrabold bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full">
                  {student.department}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">Available Courses</h4>
                <div className="flex items-center gap-2">
                  <button
                    onClick={selectAllModules}
                    className="text-[10px] text-primary hover:underline cursor-pointer"
                  >
                    Select All
                  </button>
                  <span className="text-slate-700">|</span>
                  <button
                    onClick={clearSelections}
                    className="text-[10px] text-slate-400 hover:underline cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Choose the academic modules you are attending in this current semester.
              </p>
            </div>

            {/* Courses Checkbox List */}
            {availableModules.length === 0 ? (
              <div className="p-8 text-center bg-slate-950/50 rounded-xl border border-dashed border-slate-800 text-slate-500 text-xs">
                No active courses scheduled for {student.level} in {student.department} department yet.
              </div>
            ) : (
              <div className="grid gap-3">
                {availableModules.map((m) => {
                  const isChecked = selectedModuleIds.includes(m.id);
                  return (
                    <div
                      key={m.id}
                      onClick={() => toggleModule(m.id)}
                      className={`p-4 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                        isChecked
                          ? "bg-primary/5 border-primary/40 shadow-md"
                          : "bg-slate-950/40 border-slate-800 hover:border-slate-700 hover:bg-slate-950/60"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className={`mt-0.5 h-4 w-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          isChecked ? "bg-primary border-primary text-primary-foreground" : "border-slate-700 bg-slate-950"
                        }`}>
                          {isChecked && <CheckCircle2 className="h-3.5 w-3.5" />}
                        </div>
                        <div>
                          <span className="text-xs font-bold text-slate-200 block">{m.code} - {m.name}</span>
                          <span className="text-[10px] text-slate-500 block">{m.department} Department</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-[9px] font-semibold text-slate-400 block italic">Taught by:</span>
                        <span className="text-[10px] font-bold text-slate-200 block">{m.teacherName}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Verification Footer and Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-4 border-t border-slate-800">
              <button
                onClick={handleReset}
                className="inline-flex h-9 items-center justify-center text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                Go Back
              </button>
              
              <button
                onClick={handleEnrollSubmit}
                disabled={submitting}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded bg-primary px-6 text-xs font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer transition-all shadow-md shadow-primary/10"
              >
                {submitting ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Submit Self-Enrollment ({selectedModuleIds.length} Chosen)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
