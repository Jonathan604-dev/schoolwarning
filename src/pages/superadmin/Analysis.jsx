import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, RefreshCw, Users } from "lucide-react";
import { toast } from "sonner";
import { analyticsAPI, studentAPI } from "@/lib/api";

const Card = ({ label, value, note }) => (
  <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
    <div className="text-xs font-semibold text-muted-foreground">{label}</div>
    <div className="mt-1 text-2xl font-bold text-foreground">{value}</div>
    {note && <div className="mt-1 text-xs text-muted-foreground">{note}</div>}
  </div>
);

/** How the system decides who is at risk. Keep these words the same as riskAnalysisService.js. */
const rules = (passMark) => [
  ["Attendance", "Counts for 55% of the risk. If a student has no marks yet, attendance counts for all of it."],
  ["Marks", "Count for 45% of the risk. If no attendance is recorded yet, marks count for all of it."],
  ["Below the pass mark", `A student with marks below ${passMark}% is always at least Medium risk, even with good attendance.`],
  ["Conduct", "Only when recorded: below 85 adds 10 points, below 70 adds 20 points."],
  ["School fees", "Only when recorded: below 75% paid adds 12 points, below 50% adds 25 points."],
  ["Nothing recorded", "The student is not judged and stays Low until attendance or marks are saved."],
];

export default function SuperAdminAnalysis() {
  const [stats, setStats] = useState(null);
  const [isRunning, setIsRunning] = useState(false);

  const load = useCallback(async () => {
    try {
      setStats((await analyticsAPI.getSuperAdminDashboard()).stats);
    } catch (error) {
      toast.error("Could not load the figures: " + error.message);
    }
  }, []);

  useEffect(() => {
    load();
    window.addEventListener("GSN_db_change", load);
    return () => window.removeEventListener("GSN_db_change", load);
  }, [load]);

  const recalculate = async () => {
    setIsRunning(true);
    try {
      const res = await studentAPI.reanalyzeAll();
      toast.success(`Risk checked again for ${res.count} students.`);
      await load();
    } catch (error) {
      toast.error("Could not recalculate: " + error.message);
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Early Warning Rules</h1>
          <p className="text-sm text-muted-foreground">How the system decides which students may need help.</p>
        </div>
        <button
          type="button"
          onClick={recalculate}
          disabled={isRunning}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${isRunning ? "animate-spin" : ""}`} />
          {isRunning ? "Checking..." : "Check all students again"}
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card label="High risk" value={stats?.highRiskStudents ?? "..."} note="70 points or more" />
        <Card label="Medium risk" value={stats?.mediumRiskStudents ?? "..."} note="40 to 69 points, or below the pass mark" />
        <Card
          label="Students with records"
          value={stats ? `${stats.studentsWithData} of ${stats.totalStudents}` : "..."}
          note="Attendance or marks saved this term"
        />
        <Card
          label="Last full check"
          value={!stats ? "..." : stats.risksCheckedAt ? new Date(stats.risksCheckedAt).toLocaleDateString("en-GB") : "Not yet"}
          note="Each student is also checked when marks or attendance are saved"
        />
      </div>

      {stats && stats.studentsWithData < stats.totalStudents && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            {stats.totalStudents - stats.studentsWithData} students have no attendance or marks this term, so the system cannot judge them yet.
          </span>
        </div>
      )}

      <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
        <h2 className="flex items-center gap-2 border-b border-border pb-3 text-base font-bold text-foreground">
          <Users className="h-5 w-5 text-primary" /> The rules
        </h2>
        <dl className="divide-y divide-border">
          {rules(stats?.passMark ?? 60).map(([name, text]) => (
            <div key={name} className="grid gap-1 py-3 text-sm sm:grid-cols-[180px_1fr]">
              <dt className="font-semibold text-foreground">{name}</dt>
              <dd className="text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
        <p className="border-t border-border pt-3 text-sm text-muted-foreground">
          {stats?.aiReady
            ? "The Groq AI service is connected. It writes the advice for each student and may adjust the level."
            : "The AI service is not connected. The levels come from the rules above, and the advice is standard text."}
        </p>
      </div>
    </div>
  );
}
