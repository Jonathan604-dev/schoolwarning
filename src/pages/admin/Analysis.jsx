import { useState, useEffect } from "react";
import { Brain, RefreshCw, AlertTriangle, ShieldAlert, Loader2, Send, CheckCircle2, ClipboardList } from "lucide-react";
import { toast } from "sonner";
import { studentAPI, settingsAPI } from "@/lib/api";
import { attendanceOf, marksOf, percent } from "@/lib/results";

export default function Analysis() {
  const [isSyncing, setIsSyncing] = useState(false);
  const [students, setStudents] = useState([]);
  const [interventions, setInterventions] = useState([]);
  const [thresholds, setThresholds] = useState({ attendanceLimit: 80, gpaWarningLimit: 60 });
  const [loading, setLoading] = useState(true);
  const [riskFilter, setRiskFilter] = useState("all");

  const fetchLiveRisks = async () => {
    try {
      setLoading(true);
      const [stuRes, intRes, cfgRes] = await Promise.all([
        studentAPI.getAll(),
        studentAPI.getRecentInterventions().catch(() => ({ success: false, interventions: [] })),
        settingsAPI.get().catch(() => ({ success: false })),
      ]);
      if (stuRes?.success) {
        setStudents(stuRes.students || []);
      }
      if (intRes?.success) {
        setInterventions(intRes.interventions || []);
      }
      if (cfgRes?.success && cfgRes.settings) {
        setThresholds({
          attendanceLimit: Number(cfgRes.settings.attendanceLimit || 80),
          gpaWarningLimit: Number(cfgRes.settings.gpaWarningLimit || 60),
        });
      }
    } catch (err) {
      toast.error("Failed to load early-warning reports: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveRisks();
    const onChange = () => fetchLiveRisks();
    window.addEventListener("GSN_db_change", onChange);
    return () => window.removeEventListener("GSN_db_change", onChange);
  }, []);

  const syncRiskModel = async () => {
    setIsSyncing(true);
    try {
      const res = await studentAPI.reanalyzeAll();
      if (res?.success) {
        await fetchLiveRisks();
        toast.success("Early-warning levels recalculated across all classes!");
      }
    } catch (err) {
      toast.error("Recalculation failed: " + err.message);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleLogParentFollowUp = async (s) => {
    try {
      const res = await studentAPI.intervene(
        s.id,
        "Head Teacher Follow-Up & Parent SMS",
        `Reviewed ${s.riskLevel} risk (attendance: ${percent(attendanceOf(s))}, marks: ${percent(marksOf(s))}). Parent outreach initiated.`
      );
      if (res?.success) {
        toast.success(`Follow-up recorded & parent SMS alert queued for ${s.name}.`);
        fetchLiveRisks();
      }
    } catch (err) {
      toast.error("Follow-up error: " + err.message);
    }
  };

  const warningList = students.filter((s) => {
    if (riskFilter === "all") return s.riskLevel === "High" || s.riskLevel === "Medium";
    if (riskFilter === "absences") return s.attendanceRecorded !== false && Number(s.attendance) < thresholds.attendanceLimit;
    if (riskFilter === "academic") return s.marksRecorded !== false && Number(s.avgGrade) < thresholds.gpaWarningLimit;
    return s.riskLevel === riskFilter;
  });

  const highCount = students.filter((s) => s.riskLevel === "High").length;
  const mediumCount = students.filter((s) => s.riskLevel === "Medium").length;
  const poorPerfCount = students.filter((s) => s.marksRecorded !== false && Number(s.avgGrade) < thresholds.gpaWarningLimit).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Early-Warning Reports & Follow-Up Review</h1>
          <p className="text-sm text-muted-foreground">
            Review students flagged for repeated absences (&lt;{thresholds.attendanceLimit}%) or poor marks (&lt;{thresholds.gpaWarningLimit}%) and inspect teacher follow-up activities.
          </p>
        </div>
        <button
          onClick={syncRiskModel}
          disabled={isSyncing}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer shadow-sm disabled:opacity-50"
        >
          {isSyncing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Brain className="h-4 w-4" />}
          {isSyncing ? "Recalculating..." : "Recalculate Warnings"}
        </button>
      </div>

      {/* Risk Tier Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">High Risk Warnings</span>
          <div className="text-2xl font-bold text-[color:var(--risk-high)] mt-1">{highCount} students</div>
          <span className="text-[11px] text-muted-foreground">Immediate parent outreach & meeting advised</span>
        </div>
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Medium Risk Warnings</span>
          <div className="text-2xl font-bold text-[color:var(--risk-medium)] mt-1">{mediumCount} students</div>
          <span className="text-[11px] text-muted-foreground">Teacher & guardian monitoring active</span>
        </div>
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Poor Academic Marks (&lt;{thresholds.gpaWarningLimit}%)</span>
          <div className="text-2xl font-bold text-[color:var(--uk-blue)] mt-1">{poorPerfCount} students</div>
          <span className="text-[11px] text-muted-foreground">Combined CAT & exam marks below benchmark</span>
        </div>
      </div>

      {/* Warning Reports Table */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-[color:var(--risk-high)]" />
            <h2 className="text-base font-bold text-foreground">Early-Warning Report List</h2>
          </div>
          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
            className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground"
          >
            <option value="all">All Early Warnings (High & Medium)</option>
            <option value="High">High Risk Only</option>
            <option value="Medium">Medium Risk Only</option>
            <option value="absences">Repeated Absences (&lt;{thresholds.attendanceLimit}%)</option>
            <option value="academic">Poor Academic Marks (&lt;{thresholds.gpaWarningLimit}%)</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border text-xs">
            <thead className="bg-muted/30">
              <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                <th className="px-4 py-3 font-semibold">Student</th>
                <th className="px-4 py-3 text-center font-semibold">Attendance / Marks</th>
                <th className="px-4 py-3 font-semibold">Warning Assessment</th>
                <th className="px-4 py-3 text-center font-semibold">Warning Level</th>
                <th className="px-4 py-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {loading ? (
                <tr>
                  <td colSpan="5" className="py-10 text-center text-muted-foreground">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
                  </td>
                </tr>
              ) : warningList.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-4 py-8 text-center text-muted-foreground font-semibold">
                    No students match this early-warning filter.
                  </td>
                </tr>
              ) : (
                warningList.map((r) => (
                  <tr key={r.id} className="hover:bg-accent/20 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">{r.name}</div>
                      <div className="text-[11px] text-muted-foreground">{r.level} • Parent: {r.parentName || "No contact yet"}</div>
                    </td>
                    <td className="px-4 py-3 text-center font-bold">
                      <div>Attendance: {percent(attendanceOf(r))}</div>
                      <div>Marks: {percent(marksOf(r))}</div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground max-w-md">{r.aiDescription}</td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          r.riskLevel === "High"
                            ? "bg-[color:var(--risk-high)]/15 text-[color:var(--risk-high)]"
                            : "bg-[color:var(--risk-medium)]/15 text-[color:var(--risk-medium)]"
                        }`}
                      >
                        <AlertTriangle className="h-3 w-3" /> {r.riskLevel} Risk
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleLogParentFollowUp(r)}
                        className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                      >
                        <Send className="h-3 w-3" /> Notify & Log
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Teacher Follow-Up Activities Review */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <ClipboardList className="h-5 w-5 text-emerald-600" />
          <h2 className="text-base font-bold text-foreground">Teacher & School Follow-Up Activity Log</h2>
        </div>

        {interventions.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">No follow-up interventions logged yet.</p>
        ) : (
          <div className="divide-y divide-border/60">
            {interventions.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-foreground">{inv.studentName}</span> —{" "}
                    <span className="font-semibold text-primary">{inv.type}</span>
                    <p className="text-[11px] text-muted-foreground">{inv.note}</p>
                  </div>
                </div>
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                  {inv.date} • {inv.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
