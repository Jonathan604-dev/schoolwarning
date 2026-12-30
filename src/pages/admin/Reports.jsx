import { useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { termAPI } from "@/lib/api";

const selectClass = "w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground";
const percent = (value) => (value === null ? "—" : `${value}%`);
const average = (values) =>
  values.length ? `${(values.reduce((a, b) => a + b, 0) / values.length).toFixed(1)}%` : "—";
const recorded = (rows, key) => rows.map((r) => r[key]).filter((v) => v !== null);

// Quote every value, and stop spreadsheets from running text as a formula.
const csvCell = (value) => {
  const text = String(value ?? "");
  return `"${(/^[=+\-@]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

export default function Reports() {
  const [terms, setTerms] = useState(null);
  const [termId, setTermId] = useState("");
  const [level, setLevel] = useState("all");
  const [results, setResults] = useState(null);

  useEffect(() => {
    termAPI
      .getAll()
      .then((res) => {
        setTerms(res.terms);
        setTermId(res.currentTermId || res.terms.at(-1)?.id || "");
      })
      .catch((err) => toast.error("Failed to load terms: " + err.message));
  }, []);

  useEffect(() => {
    if (!termId) return undefined;
    let active = true;
    setResults(null);
    termAPI
      .getResults(termId)
      .then((res) => active && setResults(res.results))
      .catch((err) => active && toast.error("Failed to load the report: " + err.message));
    return () => {
      active = false;
    };
  }, [termId]);

  const term = terms?.find((t) => t.id === termId);
  const levels = [...new Set((results || []).map((r) => r.level).filter(Boolean))].sort();
  const rows = (results || []).filter((r) => level === "all" || r.level === level);
  const hasRisk = rows.some((r) => r.riskLevel);

  const downloadCsv = () => {
    const header = ["Reg No", "Name", "Class", "Attendance %", "Days absent", "Average marks %", "Risk"];
    const lines = rows.map((r) => [r.regNo, r.name, r.level, r.attendance, r.missedDays, r.avgGrade, r.riskLevel]);
    const csv = [header, ...lines].map((line) => line.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `report-${term.label}${level === "all" ? "" : `-${level}`}.csv`.replace(/\s+/g, "-");
    link.click();
    URL.revokeObjectURL(url);
  };

  const summary = [
    ["Students", rows.length],
    ["Average attendance", average(recorded(rows, "attendance"))],
    ["Average marks", average(recorded(rows, "avgGrade"))],
    ["High risk", hasRisk ? rows.filter((r) => r.riskLevel === "High").length : "—"],
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">School Reports & Statistics</h1>
        <p className="text-sm text-muted-foreground">Attendance and marks for each term, by class level.</p>
      </div>

      {!terms && <Loader2 className="h-7 w-7 animate-spin text-primary" />}
      {terms?.length === 0 && (
        <p className="rounded-xl border border-border bg-card p-5 text-sm text-foreground">
          No school terms yet. Add them in{" "}
          <Link to="/admin/settings" className="font-semibold text-primary underline">
            Settings
          </Link>{" "}
          to see reports.
        </p>
      )}

      {term && (
        <>
          <div className="grid items-end gap-4 rounded-xl border border-border bg-card p-5 shadow-sm sm:grid-cols-3">
            <label className="space-y-1 text-xs font-semibold text-muted-foreground">
              <span>Term</span>
              <select value={termId} onChange={(e) => setTermId(e.target.value)} className={selectClass}>
                {terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold text-muted-foreground">
              <span>Class level</span>
              <select value={level} onChange={(e) => setLevel(e.target.value)} className={selectClass}>
                <option value="all">All levels</option>
                {levels.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={downloadCsv}
              disabled={!rows.length}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> Download CSV (opens in Excel)
            </button>
          </div>

          {!results ? (
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-primary" />
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {summary.map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-border bg-card p-4 shadow-sm">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="text-xl font-bold text-foreground">{value}</dd>
                  </div>
                ))}
              </dl>

              <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
                <table className="min-w-full text-left text-xs">
                  <thead className="bg-muted/30 text-muted-foreground">
                    <tr>
                      {["Reg No", "Name", "Class", "Attendance", "Days absent", "Average marks", "Risk"].map((h) => (
                        <th key={h} className="px-4 py-3 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-foreground">
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-2">{r.regNo}</td>
                        <td className="px-4 py-2 font-semibold">{r.name}</td>
                        <td className="px-4 py-2">{r.level}</td>
                        <td className="px-4 py-2">{percent(r.attendance)}</td>
                        <td className="px-4 py-2">{r.missedDays ?? "—"}</td>
                        <td className="px-4 py-2">{percent(r.avgGrade)}</td>
                        <td className="px-4 py-2">{r.riskLevel || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
