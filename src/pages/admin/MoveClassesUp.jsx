import { useCallback, useEffect, useState } from "react";
import { Loader2, Undo2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { moduleAPI, promotionAPI } from "@/lib/api";

const selectClass = "w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground";
const DECIDED = { moved: "Moved up", repeat: "Repeating", leave: "Left" };

export default function MoveClassesUp() {
  const [classes, setClasses] = useState(null);
  const [moves, setMoves] = useState([]);
  const [fromId, setFromId] = useState("");
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [decisions, setDecisions] = useState({});
  const [busy, setBusy] = useState(false);

  const loadMoves = useCallback(
    () => promotionAPI.getAll().then((res) => setMoves(res.moves)).catch((err) => toast.error(err.message)),
    []
  );

  useEffect(() => {
    moduleAPI
      .getAll()
      .then((res) =>
        setClasses([...res.modules].sort((a, b) => `${a.level} ${a.name}`.localeCompare(`${b.level} ${b.name}`)))
      )
      .catch((err) => toast.error("Could not load classes: " + err.message));
    loadMoves();
  }, [loadMoves]);

  const openClass = async (id) => {
    setFromId(id);
    setPreview(null);
    setDecisions({});
    setError("");
    if (!id) return;
    try {
      setPreview(await promotionAPI.preview(id));
    } catch (err) {
      setError(err.message);
    }
  };

  const open = (preview?.students || []).filter((s) => !s.decision);
  const chosen = Object.entries(decisions).filter(([, value]) => value);
  const count = (test) => chosen.filter(([, value]) => test(value)).length;
  const repeating = count((v) => v === "repeat");
  const leaving = count((v) => v === "leave");
  const moving = chosen.length - repeating - leaving;
  const withResults = open.filter((s) => s.hasCurrentResults).length;

  const run = async (action) => {
    setBusy(true);
    try {
      const res = await action();
      toast.success(res.message);
      await Promise.all([loadMoves(), openClass(fromId)]);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    const undecided = open.length - chosen.length;
    const message =
      `${preview.from.name}\n\nMove up: ${moving}\nRepeat: ${repeating}\nLeave the school: ${leaving}` +
      (undecided ? `\nNot decided yet (no change): ${undecided}` : "") +
      "\n\nStudents who move up are removed from all subjects of their old level. You can undo this.";
    if (window.confirm(message)) run(() => promotionAPI.move(fromId, Object.fromEntries(chosen)));
  };

  const undo = (move) => {
    if (window.confirm(`Undo the move from ${move.fromName}? Its students go back to that class and their old subjects.`)) {
      run(() => promotionAPI.undo(move.id));
    }
  };

  const options = (
    <>
      {preview?.targets.map((t) => (
        <option key={t.id} value={t.id}>
          Move to {t.name}
        </option>
      ))}
      <option value="repeat">Repeat</option>
      <option value="leave">Finished or left the school</option>
    </>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Move Classes Up</h1>
        <p className="text-sm text-muted-foreground">
          At the start of a new academic year, start its first term in{" "}
          <Link to="/admin/settings" className="font-semibold text-primary underline">
            Settings
          </Link>
          , then choose what happens to each student. Old marks and attendance are kept.
        </p>
      </div>

      <div className="max-w-md rounded-xl border border-border bg-card p-5 shadow-sm">
        <label className="space-y-1 text-xs font-semibold text-muted-foreground">
          <span>Class to move</span>
          <select value={fromId} disabled={!classes || busy} onChange={(e) => openClass(e.target.value)} className={selectClass}>
            <option value="">Choose a class</option>
            {classes?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.level} - {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="rounded-md bg-amber-500/10 px-3 py-2 text-sm text-foreground">{error}</p>}
      {fromId && !preview && !error && <Loader2 className="h-7 w-7 animate-spin text-primary" />}

      {preview && (
        <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm">
          <h2 className="text-sm font-bold text-foreground">
            {preview.from.name}: decisions for {preview.academicYear}
          </h2>
          {preview.targets.length === 0 && (
            <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-foreground">
              There is no class one level above {preview.from.level}. If these students should move up, create it in{" "}
              <Link to="/admin/classes" className="font-semibold text-primary underline">
                Classes
              </Link>{" "}
              first.
            </p>
          )}
          {withResults > 0 && (
            <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-foreground">
              {withResults} student(s) already have marks or attendance in {preview.term}. Check that you have started the first
              term of the new year before moving them.
            </p>
          )}

          {open.length > 0 && (
            <label className="block max-w-md space-y-1 text-xs font-semibold text-muted-foreground">
              <span>Set all {open.length} students to</span>
              <select
                value=""
                onChange={(e) => setDecisions(Object.fromEntries(open.map((s) => [s.id, e.target.value])))}
                className={selectClass}
              >
                <option value="">Choose, then change single students below</option>
                {options}
              </select>
            </label>
          )}

          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="py-2 pr-4 font-semibold">Student</th>
                  <th className="py-2 pr-4 font-semibold">Average marks in past terms</th>
                  <th className="py-2 font-semibold">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-foreground">
                {preview.students.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 pr-4">
                      <div className="font-semibold">{s.name}</div>
                      <div className="text-muted-foreground">{s.regNo}</div>
                    </td>
                    <td className="py-2 pr-4">
                      {s.pastResults.length
                        ? s.pastResults.map((r) => <div key={r.label}>{`${r.label}: ${r.avgGrade}%`}</div>)
                        : "—"}
                    </td>
                    <td className="py-2 sm:min-w-56">
                      {s.decision ? (
                        `${DECIDED[s.decision.action]}${s.decision.action === "moved" ? ` from ${s.decision.fromClass}` : ""}`
                      ) : (
                        <select
                          aria-label={`Decision for ${s.name}`}
                          value={decisions[s.id] || ""}
                          onChange={(e) => setDecisions({ ...decisions, [s.id]: e.target.value })}
                          className={selectClass}
                        >
                          <option value="">Not decided</option>
                          {options}
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {preview.students.length === 0 && <p className="py-4 text-xs text-muted-foreground">No students in this class.</p>}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 text-xs text-muted-foreground">
            <span>
              Move up {moving}, repeat {repeating}, leave {leaving}
            </span>
            <button
              type="button"
              onClick={save}
              disabled={busy || chosen.length === 0}
              className="h-9 rounded-md bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer disabled:opacity-50"
            >
              {busy ? "Saving..." : "Save decisions"}
            </button>
          </div>
        </div>
      )}

      {moves.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <h2 className="mb-2 text-sm font-bold text-foreground">Past moves</h2>
          <ul className="divide-y divide-border text-xs">
            {moves.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-2 py-2">
                <div className="mr-auto">
                  <div className="font-semibold text-foreground">{m.fromName}</div>
                  <div className="text-muted-foreground">
                    {m.academicYear}: {m.moved} moved up, {m.repeated} repeating, {m.left} left. {m.date.slice(0, 10)}, {m.by}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => undo(m)}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2.5 font-semibold text-foreground hover:bg-accent cursor-pointer disabled:opacity-50"
                >
                  <Undo2 className="h-3 w-3" /> Undo
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
