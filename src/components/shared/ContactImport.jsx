import { useMemo, useState } from "react";
import { Download, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { parentAPI } from "@/lib/api";
import { downloadCsv, parseCsv } from "@/lib/csv";

const HEADERS = ["Reg No", "Student", "Class", "Parent name", "Parent phone", "Parent email"];
const hasContact = (s) =>
  [s.parentPhone, s.fatherPhone, s.motherPhone, s.parentEmail, s.fatherEmail, s.motherEmail].some((v) => String(v || "").trim());

/** Add parent phones and emails for a whole class from a spreadsheet. */
export default function ContactImport({ students, onDone }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const missing = useMemo(() => students.filter((s) => !hasContact(s)), [students]);

  const download = () => {
    const rows = [...missing]
      .sort((a, b) => String(a.regNo).localeCompare(String(b.regNo)))
      .map((s) => [s.regNo, s.name, s.courseName || s.level || "", "", "", ""]);
    downloadCsv("parent-contacts.csv", [HEADERS, ...rows]);
  };

  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setResult(null);
    try {
      const [header, ...body] = parseCsv(await file.text());
      const column = (name) => header.findIndex((h) => h.trim().toLowerCase() === name.toLowerCase());
      const [regNo, parentName, phone, email] = [HEADERS[0], ...HEADERS.slice(3)].map(column);
      if (regNo < 0 || (phone < 0 && email < 0)) {
        throw new Error("Use the downloaded list, save it as CSV, and keep its first line.");
      }
      const rows = body
        .map((r, i) => ({ line: i + 2, regNo: r[regNo], parentName: r[parentName], phone: r[phone], email: r[email] }))
        .filter((r) => r.regNo?.trim());
      const res = await parentAPI.importContacts(rows);
      setResult(res);
      toast[res.errors.length ? "warning" : "success"](res.message);
      onDone?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!students.length) return null;
  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-3 text-xs">
      <div>
        <h2 className="text-sm font-bold text-foreground">Add parent contacts from a list</h2>
        <p className={missing.length ? "font-semibold text-red-700 dark:text-red-300" : "text-muted-foreground"}>
          {missing.length
            ? `${missing.length} of ${students.length} students have no parent phone or email, so their parents get no messages.`
            : "Every student has a parent contact."}
        </p>
        <p className="text-muted-foreground">
          Download the list, fill in the last three columns in Excel, save it as CSV, then upload it. Empty rows are skipped.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={download}
          disabled={!missing.length}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 font-semibold text-foreground hover:bg-muted cursor-pointer disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" /> Download list
        </button>
        <label className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer focus-within:ring-2 focus-within:ring-ring">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} Upload filled list
          <input type="file" accept=".csv,text/csv" onChange={upload} disabled={busy} className="sr-only" />
        </label>
      </div>
      {result?.errors.length > 0 && (
        <ul className="max-h-40 overflow-auto space-y-1 text-red-700 dark:text-red-300">
          {result.errors.map((e) => (
            <li key={e.line}>Line {e.line} ({e.regNo}): {e.message}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
