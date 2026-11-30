import { useEffect, useState } from "react";
import { FileText, Download, RefreshCw, Lock, BookOpen } from "lucide-react";
import { toast } from "sonner";
import { moduleAPI, studentAPI } from "@/lib/api";

function csvCell(val) {
  return `"${String(val ?? "").replace(/"/g, '""')}"`;
}

export default function TeacherReports() {
  const [modules, setModules] = useState([]);
  const [students, setStudents] = useState([]);
  const [selectedModule, setSelectedModule] = useState("all");
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    try {
      setLoading(true);
      const [modRes, stuRes] = await Promise.all([moduleAPI.getAll(), studentAPI.getAll()]);
      if (modRes?.success) setModules(modRes.modules || []);
      if (stuRes?.success) setStudents(stuRes.students || []);
    } catch (err) {
      toast.error("Failed to load assigned class data: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const scopedStudents =
    selectedModule === "all" ? students : students.filter((s) => s.moduleId === selectedModule);

  const exportCsv = () => {
    const header = [
      "Reg No",
      "Student Name",
      "Class Level",
      "Subject",
      "Attendance %",
      "CAT Mark",
      "Exam Mark",
      "Total Average %",
      "Warning Level",
      "Parent Contact",
    ]
      .map(csvCell)
      .join(",");

    const rows = scopedStudents.map((s) =>
      [
        s.regNo || "",
        s.name,
        s.level || "Senior 1",
        s.courseName || "Assigned Subject",
        `${s.attendance}%`,
        s.cat ?? 0,
        s.exam ?? 0,
        `${s.avgGrade}%`,
        s.riskLevel,
        s.parentPhone || s.parentName || "",
      ]
        .map(csvCell)
        .join(",")
    );

    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `GSN_Teacher_Class_Report_${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Assigned class & subject CSV report downloaded!");
  };

  const printReport = () => {
    const container = document.createElement("div");
    container.id = "print-report-container";
    container.innerHTML = `
      <div style="font-family: Arial, sans-serif; padding: 24px; color: #0f172a;">
        <h1 style="margin:0;color:#1e3a8a;">G.S NYAGATARE — Teacher Class & Subject Report</h1>
        <p style="font-size:12px;color:#64748b;">Generated ${new Date().toLocaleDateString()} • Scoped strictly to assigned classes & subjects (${scopedStudents.length} learners)</p>
        <table style="width:100%;border-collapse:collapse;margin-top:16px;font-size:11px;">
          <thead>
            <tr style="background:#f1f5f9;text-align:left;">
              <th style="padding:8px;border-bottom:2px solid #cbd5e1;">Reg No</th>
              <th style="padding:8px;border-bottom:2px solid #cbd5e1;">Student</th>
              <th style="padding:8px;border-bottom:2px solid #cbd5e1;">Class / Subject</th>
              <th style="padding:8px;border-bottom:2px solid #cbd5e1;">Attendance</th>
              <th style="padding:8px;border-bottom:2px solid #cbd5e1;">Marks (CAT+Exam)</th>
              <th style="padding:8px;border-bottom:2px solid #cbd5e1;">Warning</th>
            </tr>
          </thead>
          <tbody>
            ${scopedStudents
              .map(
                (s) => `
              <tr>
                <td style="padding:7px;border-bottom:1px solid #e2e8f0;">${s.regNo || "-"}</td>
                <td style="padding:7px;border-bottom:1px solid #e2e8f0;">${s.name}</td>
                <td style="padding:7px;border-bottom:1px solid #e2e8f0;">${s.level} • ${s.courseName || ""}</td>
                <td style="padding:7px;border-bottom:1px solid #e2e8f0;">${s.attendance}%</td>
                <td style="padding:7px;border-bottom:1px solid #e2e8f0;">${s.avgGrade}% (${s.cat || 0}+${s.exam || 0})</td>
                <td style="padding:7px;border-bottom:1px solid #e2e8f0;">${s.riskLevel}</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `;
    document.body.appendChild(container);
    setTimeout(() => {
      window.print();
      document.body.removeChild(container);
    }, 200);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Assigned Class & Subject Reports</h1>
          <p className="text-sm text-muted-foreground">
            Generate attendance and academic progress reports exclusively for your assigned classes and subjects.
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
        <span>Reports include only classes and subjects assigned to you. Unassigned classes are restricted.</span>
      </div>

      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-4">
        <BookOpen className="h-4 w-4 text-primary" />
        <select
          value={selectedModule}
          onChange={(e) => setSelectedModule(e.target.value)}
          className="rounded-md border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground"
        >
          <option value="all">All My Assigned Subjects ({modules.length})</option>
          {modules.map((m) => (
            <option key={m.id} value={m.id}>
              {m.code} — {m.name} ({m.level})
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-primary">
              <FileText className="h-5 w-5" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Printable PDF Report</span>
            </div>
            <h3 className="text-base font-bold text-foreground">Assigned Class Attendance & Marks Summary</h3>
            <p className="text-xs text-muted-foreground">
              Printable overview for {scopedStudents.length} assigned students covering attendance %, CAT + exam totals, and warning levels.
            </p>
          </div>
          <button
            onClick={printReport}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground cursor-pointer self-end"
          >
            <Download className="h-3.5 w-3.5" /> Print / Save PDF
          </button>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-emerald-600">
              <FileText className="h-5 w-5" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">CSV Spreadsheet</span>
            </div>
            <h3 className="text-base font-bold text-foreground">Class Roster & Guardian Contact Export</h3>
            <p className="text-xs text-muted-foreground">
              Download CSV spreadsheet containing attendance percentages, continuous assessment marks, exam scores, and parent phone contacts.
            </p>
          </div>
          <button
            onClick={exportCsv}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-emerald-600 px-4 text-xs font-semibold text-white cursor-pointer self-end"
          >
            <Download className="h-3.5 w-3.5" /> Download CSV
          </button>
        </div>
      </div>
    </div>
  );
}
