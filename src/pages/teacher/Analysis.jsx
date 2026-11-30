import { useEffect, useState } from "react";
import {
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Send,
  ClipboardList,
  RefreshCw,
  Plus,
  X,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import { studentAPI, settingsAPI } from "@/lib/api";

export default function Analysis() {
  const [students, setStudents] = useState([]);
  const [interventions, setInterventions] = useState([]);
  const [thresholds, setThresholds] = useState({ attendanceLimit: 80, gpaWarningLimit: 60 });
  const [loading, setLoading] = useState(true);
  const [actionModal, setActionModal] = useState(null);
  const [actionForm, setActionForm] = useState({
    type: "Academic Support & Guidance",
    note: "",
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const [stuRes, intRes, cfgRes] = await Promise.all([
        studentAPI.getAll(),
        studentAPI.getRecentInterventions().catch(() => ({ success: false, interventions: [] })),
        settingsAPI.get().catch(() => ({ success: false })),
      ]);
      if (stuRes?.success) setStudents(stuRes.students || []);
      if (intRes?.success) setInterventions(intRes.interventions || []);
      if (cfgRes?.success && cfgRes.settings) {
        setThresholds({
          attendanceLimit: Number(cfgRes.settings.attendanceLimit || 80),
          gpaWarningLimit: Number(cfgRes.settings.gpaWarningLimit || 60),
        });
      }
    } catch (err) {
      toast.error("Failed to load early warnings: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const onChange = () => loadData();
    window.addEventListener("GSN_db_change", onChange);
    return () => window.removeEventListener("GSN_db_change", onChange);
  }, []);

  const handleReviewWarning = async (student, notifyParent) => {
    try {
      const res = await studentAPI.reviewWarning(student.id, { notifyParent });
      if (res?.success) {
        toast.success(res.message);
        loadData();
      }
    } catch (err) {
      toast.error("Warning review failed: " + err.message);
    }
  };

  const handleLogActivity = async (e) => {
    e.preventDefault();
    if (!actionModal || !actionForm.note.trim()) return;
    try {
      const res = await studentAPI.intervene(actionModal.id, actionForm.type, actionForm.note.trim());
      if (res?.success) {
        toast.success(`${actionForm.type} logged for ${actionModal.name}.`);
        setActionModal(null);
        setActionForm({ type: "Academic Support & Guidance", note: "" });
        loadData();
      }
    } catch (err) {
      toast.error("Failed to save activity: " + err.message);
    }
  };

  const flaggedStudents = students.filter(
    (s) =>
      s.riskLevel !== "Low" ||
      Number(s.attendance) < thresholds.attendanceLimit ||
      Number(s.avgGrade) < thresholds.gpaWarningLimit
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Early-Warning Review & Intervention Follow-Ups
          </h1>
          <p className="text-sm text-muted-foreground">
            Review system warnings before parent SMS notification, provide academic guidance, and record interventions, calls, and meetings.
          </p>
        </div>
        <button
          onClick={loadData}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-semibold cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-xs text-muted-foreground">
        <Lock className="h-4 w-4 text-primary shrink-0" />
        <span>
          <strong className="text-foreground">Teacher Review Workflow:</strong> Review each warning for learners in your assigned classes first, then dispatch parent SMS notifications or log tutoring/counseling follow-ups.
        </span>
      </div>

      {/* Flagged Assigned Students Table */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <ShieldAlert className="h-5 w-5 text-[color:var(--risk-high)]" />
          <h2 className="text-base font-bold text-foreground">
            Warnings Requiring Teacher Review ({flaggedStudents.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border text-xs">
            <thead className="bg-muted/30">
              <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                <th className="px-4 py-3 font-semibold">Assigned Student</th>
                <th className="px-4 py-3 font-semibold">Subject / Metrics</th>
                <th className="px-4 py-3 font-semibold">Warning Assessment</th>
                <th className="px-4 py-3 text-center font-semibold">Review Status</th>
                <th className="px-4 py-3 text-right font-semibold">Review & Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {flaggedStudents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-muted-foreground">
                    No early-warning alerts in your assigned classes.
                  </td>
                </tr>
              ) : (
                flaggedStudents.map((s) => (
                  <tr key={s.id} className="hover:bg-accent/20">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">{s.name}</div>
                      <div className="text-[11px] text-muted-foreground">Parent: {s.parentName || "Linked Guardian"}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-foreground">Att: {s.attendance}% • Marks: {s.avgGrade}%</div>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600">
                        <AlertTriangle className="h-3 w-3" /> {s.riskLevel} Risk
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground max-w-sm">{s.aiDescription}</td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          s.warningReviewed ? "bg-emerald-500/10 text-emerald-600" : "bg-amber-500/10 text-amber-600"
                        }`}
                      >
                        {s.warningReviewed ? `Reviewed (${s.warningReviewedAt || "Yes"})` : "Pending Review"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {!s.warningReviewed && (
                          <button
                            onClick={() => handleReviewWarning(s, false)}
                            className="inline-flex h-7 items-center gap-1 rounded border border-border bg-background px-2.5 text-[11px] font-semibold hover:bg-muted cursor-pointer"
                          >
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Review Only
                          </button>
                        )}
                        <button
                          onClick={() => handleReviewWarning(s, true)}
                          className="inline-flex h-7 items-center gap-1 rounded bg-primary px-2.5 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                        >
                          <Send className="h-3 w-3" /> Notify Parent (SMS)
                        </button>
                        <button
                          onClick={() => {
                            setActionModal(s);
                            setActionForm({ type: "Academic Support & Guidance", note: "" });
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded border border-border bg-background px-2.5 text-[11px] font-semibold hover:bg-muted cursor-pointer"
                        >
                          <Plus className="h-3 w-3" /> Log Action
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

      {/* Follow-Up Activity Log */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <ClipboardList className="h-5 w-5 text-emerald-600" />
          <h2 className="text-base font-bold text-foreground">Recorded Interventions, Calls, Meetings & Guidance</h2>
        </div>

        {interventions.length === 0 ? (
          <p className="py-4 text-center text-xs text-muted-foreground">No interventions logged for your students yet.</p>
        ) : (
          <div className="divide-y divide-border/60 text-xs">
            {interventions.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <span className="font-bold text-foreground">{inv.studentName}</span> —{" "}
                  <span className="font-semibold text-primary">{inv.type}</span>
                  <p className="text-[11px] text-muted-foreground">{inv.note}</p>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {inv.date} • {inv.teacherName || "Class Teacher"} • {inv.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal */}
      {actionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">Record Follow-Up ({actionModal.name})</h2>
              <button onClick={() => setActionModal(null)} className="text-muted-foreground hover:text-foreground cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleLogActivity} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Support / Intervention Type</label>
                <select
                  value={actionForm.type}
                  onChange={(e) => setActionForm({ ...actionForm, type: e.target.value })}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  <option value="Academic Support & Guidance">Academic Support & Guidance</option>
                  <option value="Parent Phone Call">Parent Phone Call</option>
                  <option value="Parent-Teacher Meeting">Parent-Teacher Meeting</option>
                  <option value="Counseling Referral">Counseling Referral</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Summary & Guidance Given *</label>
                <textarea
                  rows={4}
                  required
                  value={actionForm.note}
                  onChange={(e) => setActionForm({ ...actionForm, note: e.target.value })}
                  placeholder="Enter academic guidance, remedial plan, or parent call summary..."
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground resize-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setActionModal(null)} className="rounded-md border border-border px-4 py-2 text-xs font-semibold text-muted-foreground cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer">
                  Save Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
