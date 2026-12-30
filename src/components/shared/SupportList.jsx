import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { marksAPI, studentAPI } from "@/lib/api";

const outlook = (s) => {
  if (s.examDone) return "Final exam already done";
  if (s.neededInExam === null) return "—";
  if (s.neededInExam > 100) return "Cannot reach the limit with the final exam alone";
  return `Needs ${s.neededInExam}% in the final exam`;
};

/** Early warning for one subject: who may need extra support before the end of the term. */
export default function SupportList({ moduleId }) {
  const [data, setData] = useState(null);
  const [savingId, setSavingId] = useState(null);

  const load = useCallback(() => marksAPI.getSupport(moduleId).then(setData).catch(() => {}), [moduleId]);
  useEffect(() => {
    setData(null);
    if (!moduleId) return undefined;
    load();
    const onChange = (e) => {
      if (["student_change", "settings_change"].includes(e?.detail?.type)) load();
    };
    window.addEventListener("GSN_db_change", onChange);
    return () => window.removeEventListener("GSN_db_change", onChange);
  }, [moduleId, load]);

  const plan = async (s) => {
    setSavingId(s.studentId);
    try {
      await studentAPI.intervene(s.studentId, "Extra Support", `Extra support planned. ${s.reasons.join(". ")}.`, {
        moduleId,
        notifyParent: false,
      });
      toast.success(`Extra support planned for ${s.name}.`);
      await load();
    } catch (err) {
      toast.error("Could not save: " + err.message);
    } finally {
      setSavingId(null);
    }
  };

  const students = data?.students || [];
  if (!students.length) return null;
  const weak = students.filter((s) => s.level === "support").length;

  return (
    <section className="rounded-2xl border border-amber-500/40 bg-card p-4 shadow-sm space-y-3" aria-live="polite">
      <div>
        <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
          <AlertTriangle className="h-4 w-4 text-amber-600" /> Early warning: extra support before the end of the term
        </h2>
        <p className="text-xs text-muted-foreground">
          {weak} below {data.passMark}% and {students.length - weak} to watch{data.termLabel ? ` in ${data.termLabel}` : ""}.
        </p>
      </div>
      <div className="max-h-96 overflow-auto">
        <table className="w-full text-left text-xs">
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1.5 pr-3">Student</th>
              <th className="py-1.5 pr-3">Average</th>
              <th className="py-1.5 pr-3">Why</th>
              <th className="py-1.5 pr-3">To reach {data.passMark}%</th>
              <th className="py-1.5">Support</th>
            </tr>
          </thead>
          <tbody>
            {students.map((s) => (
              <tr key={s.studentId} className="border-t border-border text-foreground">
                <td className="py-2 pr-3 font-semibold">{s.name}</td>
                <td className={`py-2 pr-3 font-bold ${s.level === "support" ? "text-red-700 dark:text-red-300" : "text-amber-700 dark:text-amber-300"}`}>
                  {s.avgGrade}%
                </td>
                <td className="py-2 pr-3">{s.reasons.join(". ")}</td>
                <td className="py-2 pr-3">{outlook(s)}</td>
                <td className="py-2">
                  {s.supportPlanned ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Planned {s.supportPlanned.date}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => plan(s)}
                      disabled={savingId === s.studentId}
                      className="whitespace-nowrap rounded-md border border-border px-2.5 py-1 font-semibold hover:bg-muted cursor-pointer disabled:opacity-50"
                    >
                      Plan extra support
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
