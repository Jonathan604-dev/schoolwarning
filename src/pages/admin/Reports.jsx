import { useState, useEffect } from "react";
import { FileText, Download, RefreshCw, Check, Info, Sparkles, BarChart2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { studentAPI } from "@/lib/api";

export default function Reports() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedDept, setSelectedDept] = useState("all");
  const [selectedPeriod, setSelectedPeriod] = useState("current");
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [isExportingCSV, setIsExportingCSV] = useState(false);

  const fetchReportsData = async () => {
    try {
      setLoading(true);
      const res = await studentAPI.getAll();
      if (res?.success) {
        setStudents(res.students || []);
      }
    } catch (err) {
      toast.error("Failed to load reports metadata: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReportsData();
  }, []);

  // Filter students by selected parameter
  const getFilteredStudents = () => {
    return students.filter((s) => {
      if (selectedDept === "all") return true;
      if (selectedDept === "cs") {
        return s.department?.toLowerCase().includes("math") || s.department?.toLowerCase().includes("sci");
      }
      if (selectedDept === "business") {
        return s.department?.toLowerCase().includes("lang") || s.department?.toLowerCase().includes("hum");
      }
      return true;
    });
  };

  const filteredList = getFilteredStudents();
  const highRiskCount = filteredList.filter((s) => s.riskLevel === "High").length;
  const avgAttendanceRate = filteredList.length > 0
    ? (filteredList.reduce((acc, s) => acc + parseFloat(s.attendance || 0), 0) / filteredList.length).toFixed(1)
    : "0.0";

  const exportPDF = () => {
    setIsExportingPDF(true);
    toast.info("Assembling campus performance data and compiling AI retention summaries...");

    setTimeout(() => {
      // Build a beautiful text/markdown report summarizing the campus analytics
      const reportContent = `
============================================================
G.S NYAGATARE Early Warning System - STUDENT RETENTION EXECUTIVE BRIEF
Generated on: ${new Date().toLocaleString()}
Target Campus: G.S NYAGATARE Main School
Academic Period: ${selectedPeriod === "current" ? "Spring 2026 (Current)" : "Fall 2025 (Previous)"}
Filtered Department: ${selectedDept === "all" ? "All Departments" : selectedDept === "cs" ? "Computer Science" : "Business & Finance"}
============================================================

EXECUTIVE METRIC SUMMARY:
-------------------------
- Total Enrolled Students Scanned: ${filteredList.length}
- Campus Average Attendance Ratio: ${avgAttendanceRate}%
- Active High-Risk Student Flags: ${highRiskCount}

CRITICAL RETENTION AUDIT ROSTER:
-------------------------------
${filteredList.map((s, idx) => `${idx + 1}. [${s.regNo || "N/A"}] ${s.name} - Attendance: ${s.attendance}% - Risk: ${s.riskLevel} (Confidence: ${s.confidenceScore}%)`).join("\n")}

============================================================
Generated dynamically by G.S NYAGATARE AI retention intelligence engine.
============================================================
      `;

      const blob = new Blob([reportContent], { type: "text/plain;charset=utf-8" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.setAttribute("download", `GSN_Executive_Report_${selectedDept}_${selectedPeriod}.txt`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setIsExportingPDF(false);
      toast.success("Executive PDF/Text report generated and downloaded successfully!");
    }, 1800);
  };

  const exportCSV = () => {
    setIsExportingCSV(true);
    toast.info("Extracting campus attendance charts and active warning logs...");

    setTimeout(() => {
      // Build a standard CSV table containing complete active warning logs
      const headers = ["Reg No", "Student Name", "Email", "Department", "Attendance Rate", "Grade Level", "Risk Index", "Confidence Rating"];
      const rows = filteredList.map((s) => [
        s.regNo || "N/A",
        s.name || "",
        s.email || "",
        s.department || "",
        `${s.attendance}%`,
        s.level || "Year 1",
        s.riskLevel || "Low",
        `${s.confidenceScore}%`,
      ]);

      const csvContent = "data:text/csv;charset=utf-8,"
        + [headers.join(","), ...rows.map((e) => e.map((val) => `"${val}"`).join(","))].join("\n");

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `GSN_AtRisk_Faculty_Roster_${selectedDept}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setIsExportingCSV(false);
      toast.success("Roster spreadsheet compiled and downloaded successfully!");
    }, 1500);
  };

  const reports = [
    {
      title: "School Attendance, Performance & Early-Warning Report",
      type: "Executive Summary",
      size: `${(filteredList.length * 0.2 + 1.2).toFixed(1)} KB`,
      desc: `School-wide summary of student attendance (${avgAttendanceRate}%), academic performance, repeated absences, early warnings, and parent outreach across ${filteredList.length} learners.`,
      action: exportPDF,
      loading: isExportingPDF,
    },
    {
      title: "At-Risk & Repeated Absences Roster",
      type: "CSV Spreadsheet",
      size: `${(filteredList.length * 0.1 + 0.5).toFixed(1)} KB`,
      desc: "Detailed CSV roster of learners flagged by the early-warning system, categorized by class section, attendance %, academic marks, and risk level.",
      action: exportCSV,
      loading: isExportingCSV,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">School Reports & Statistics</h1>
          <p className="text-sm text-muted-foreground">Generate school-wide attendance, academic performance, early-warning, and parent engagement reports for G.S NYAGATARE.</p>
        </div>
        <button
          onClick={fetchReportsData}
          disabled={loading}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-semibold hover:bg-accent transition-all cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Advisory Alert */}
      <div className="flex items-start gap-3 rounded-xl border border-border bg-[color:var(--uk-blue)]/5 p-4 text-[color:var(--uk-blue)]">
        <Info className="h-5 w-5 shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <span className="font-bold uppercase tracking-wider block">Information Advisory</span>
          <p className="text-muted-foreground leading-relaxed">
            These documents summarize midterm student indices. Use these reports to coordinate counselling sessions and schedule parent consultations with G.S NYAGATARE faculty advisors.
          </p>
        </div>
      </div>

      {/* Reports Grid */}
      <div className="grid gap-6 md:grid-cols-2 relative min-h-[160px]">
        {loading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-card/60 backdrop-blur-xs">
            <Loader2 className="h-7 w-7 text-primary animate-spin" />
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider mt-1.5 animate-pulse">Syncing reports dashboard...</span>
          </div>
        )}

        {reports.map((r, idx) => (
          <div key={idx} className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-sm transition-all hover:border-primary/40 hover:-translate-y-0.5">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-primary">
                <FileText className="h-5 w-5" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{r.type} • {r.size}</span>
              </div>
              <h3 className="text-base font-bold text-foreground">{r.title}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{r.desc}</p>
            </div>

            <div className="mt-5 border-t border-border/60 pt-4 flex items-center justify-end">
              <button
                onClick={r.action}
                disabled={r.loading || loading}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-transform active:scale-95 disabled:opacity-50 cursor-pointer shadow-sm"
              >
                {r.loading ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {r.loading ? "Generating..." : "Download Report"}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Analytical Preview Form */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <BarChart2 className="h-5 w-5 text-primary" />
          <h2 className="text-base font-bold text-foreground">Interactive Report Parameters</h2>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); toast.success("Campus report filters registered!"); }} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">Assigned Department</label>
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
            >
              <option value="all">All Sections (Consolidated)</option>
              <option value="cs">Mathematics & Sciences</option>
              <option value="business">Languages & Humanities</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">Class Semester Period</label>
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
            >
              <option value="current">Current Semester (Spring 2026)</option>
              <option value="previous">Previous Semester (Fall 2025)</option>
            </select>
          </div>

          <div className="sm:col-span-2 flex justify-end">
            <button
              type="submit"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-[color:var(--uk-blue)] px-4 text-xs font-semibold text-white hover:bg-[color:var(--uk-blue)]/90 cursor-pointer shadow-sm transition-transform active:scale-95"
            >
              <Sparkles className="h-4 w-4" /> Apply Report Parameters
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
