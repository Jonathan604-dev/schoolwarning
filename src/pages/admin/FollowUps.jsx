import { useCallback, useEffect, useState } from "react";
import { HeartHandshake, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { studentAPI } from "@/lib/api";

const PAGE = 100;

/** Everything teachers and the Head Teacher recorded for students: support, reviews, calls to parents. */
export default function FollowUps() {
  const [items, setItems] = useState(null);
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(PAGE);

  const load = useCallback(async () => {
    try {
      const res = await studentAPI.getRecentInterventions();
      setItems(res.interventions || []);
    } catch (err) {
      toast.error("Could not load the follow-ups: " + err.message);
      setItems((old) => old || []);
    }
  }, []);

  useEffect(() => {
    load();
    const onChange = (e) => e.detail?.type === "student_change" && load();
    window.addEventListener("GSN_db_change", onChange);
    return () => window.removeEventListener("GSN_db_change", onChange);
  }, [load]);

  const q = search.trim().toLowerCase();
  const list = (items || []).filter((i) =>
    [i.studentName, i.type, i.note, i.teacherName].some((v) => String(v || "").toLowerCase().includes(q))
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Student Follow-Ups</h1>
        <p className="text-sm text-muted-foreground">Support, warning reviews and parent contact recorded for each student.</p>
      </div>

      <label className="relative block max-w-md">
        <span className="sr-only">Search follow-ups</span>
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <input
          value={search}
          onChange={(e) => { setSearch(e.target.value); setShown(PAGE); }}
          placeholder="Search student, type, note or teacher..."
          className="w-full rounded-md border border-border bg-card py-2 pl-9 pr-3 text-sm text-foreground"
        />
      </label>

      <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
        <table className="min-w-full divide-y divide-border text-left text-xs">
          <thead className="bg-muted/30 text-[10px] uppercase tracking-wider text-muted-foreground">
            <tr>
              {["Date", "Student", "Type", "Note", "Recorded by", "Status"].map((h) => (
                <th key={h} className="px-4 py-3 font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {list.slice(0, shown).map((i) => (
              <tr key={i.id} className="align-top">
                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{i.date}</td>
                <td className="px-4 py-3 font-semibold">
                  <Link to={`/admin/students/${i.studentId}`} className="text-foreground hover:text-primary hover:underline">{i.studentName}</Link>
                </td>
                <td className="px-4 py-3 text-foreground">{i.type}</td>
                <td className="max-w-md px-4 py-3 text-muted-foreground">{i.note}</td>
                <td className="px-4 py-3 text-muted-foreground">{i.teacherName}</td>
                <td className="whitespace-nowrap px-4 py-3 font-semibold text-foreground">{i.status}</td>
              </tr>
            ))}
            {list.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                  <HeartHandshake className="mx-auto mb-2 h-6 w-6" />
                  {!items ? "Loading..." : q ? "Nothing matches your search." : "No follow-up has been recorded yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {list.length > shown && (
        <button type="button" onClick={() => setShown(shown + PAGE)} className="rounded-md border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer">
          Show more ({list.length - shown} left)
        </button>
      )}
    </div>
  );
}
