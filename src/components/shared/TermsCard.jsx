import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Edit2, Loader2, Play, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { termAPI } from "@/lib/api";

const EMPTY = { name: "Term 1", academicYear: "", startDate: "", endDate: "" };
const inputClass = "w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground";
const iconButton =
  "rounded-md border border-border p-1.5 text-muted-foreground hover:text-foreground cursor-pointer disabled:opacity-50";

// Local calendar day, not UTC.
const today = () => new Date().toLocaleDateString("en-CA");

/** Set up school terms and choose the current one. */
export default function TermsCard() {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    termAPI.getAll().then(setData).catch((err) => toast.error("Could not load terms: " + err.message));
  }, []);
  useEffect(load, [load]);

  const run = async (action) => {
    setBusy(true);
    try {
      const res = await action();
      setData(res);
      toast.success(res.message);
      return true;
    } catch (err) {
      toast.error(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setForm(EMPTY);
    setEditingId(null);
  };

  const submit = async (e) => {
    e.preventDefault();
    const ok = await run(() => (editingId ? termAPI.update(editingId, form) : termAPI.create(form)));
    if (ok) reset();
  };

  const activate = (term) => {
    const message =
      `Start ${term.label}?\n\nAttendance, marks and risk will show this term only. ` +
      "Records from other terms are kept, and you can switch back.";
    if (window.confirm(message)) run(() => termAPI.activate(term.id));
  };

  const terms = data?.terms || [];
  const current = terms.find((t) => t.id === data?.currentTermId);
  const day = today();
  const outOfDate = current && (day < current.startDate || day > current.endDate);

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="flex items-center gap-2 border-b border-border pb-3">
        <CalendarDays className="h-5 w-5 text-primary" />
        <h2 className="text-sm font-bold text-foreground">School Terms</h2>
        {!data && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
      </div>

      {data && !current && (
        <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-foreground">
          No term is started, so all attendance and marks are counted together. Add your terms, then start the current one.
        </p>
      )}
      {outOfDate && (
        <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-foreground">
          Today is outside {current.label}. New attendance and marks will not count until you start the right term or correct
          its dates.
        </p>
      )}

      {terms.length > 0 && (
        <ul className="divide-y divide-border text-xs">
          {terms.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-2 py-2">
              <div className="mr-auto">
                <span className="font-semibold text-foreground">{t.label}</span>
                {t.id === current?.id && <span className="ml-2 font-bold text-primary">Current</span>}
                <div className="text-muted-foreground">
                  {t.startDate} to {t.endDate}
                </div>
              </div>
              {t.id !== current?.id && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => activate(t)}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2.5 font-semibold text-primary hover:bg-primary/10 cursor-pointer disabled:opacity-50"
                >
                  <Play className="h-3 w-3" /> Start this term
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                aria-label={`Edit ${t.label}`}
                onClick={() => {
                  setEditingId(t.id);
                  setForm({ name: t.name, academicYear: t.academicYear, startDate: t.startDate, endDate: t.endDate });
                }}
                className={iconButton}
              >
                <Edit2 className="h-3.5 w-3.5" />
              </button>
              {t.id !== current?.id && (
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Delete ${t.label}`}
                  onClick={() => window.confirm(`Delete ${t.label}? Attendance and marks are kept.`) && run(() => termAPI.remove(t.id))}
                  className={iconButton}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={submit} className="grid items-end gap-3 text-xs font-semibold text-muted-foreground sm:grid-cols-5">
        <label className="space-y-1">
          <span>Term</span>
          <select value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass}>
            <option>Term 1</option>
            <option>Term 2</option>
            <option>Term 3</option>
          </select>
        </label>
        <label className="space-y-1">
          <span>Academic year</span>
          <input
            required
            pattern="[0-9]{4}(-[0-9]{4})?"
            title="For example 2026-2027"
            placeholder="2026-2027"
            value={form.academicYear}
            onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
            className={inputClass}
          />
        </label>
        <label className="space-y-1">
          <span>First day</span>
          <input type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className={inputClass} />
        </label>
        <label className="space-y-1">
          <span>Last day</span>
          <input type="date" required value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className={inputClass} />
        </label>
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={busy}
            className="h-9 flex-1 rounded-md bg-primary px-4 text-primary-foreground hover:bg-primary/90 cursor-pointer disabled:opacity-50"
          >
            {editingId ? "Save" : "Add term"}
          </button>
          {editingId && (
            <button type="button" onClick={reset} className="h-9 rounded-md border border-border px-3 cursor-pointer">
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
