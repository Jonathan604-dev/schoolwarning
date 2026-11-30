import { useState } from "react";
import { FileText, Download, RefreshCw, ShieldCheck, Info } from "lucide-react";
import { toast } from "sonner";
import { analyticsAPI, logsAPI, userAPI } from "@/lib/api";

function toCsvCell(val) {
  const s = String(val ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

export default function Reports() {
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const exportPDF = async () => {
    setIsExportingPDF(true);
    toast.info("Compiling G.S NYAGATARE System Governance & Security Report...");

    try {
      const [dashRes, usersRes, logsRes] = await Promise.all([
        analyticsAPI.getSuperAdminDashboard(),
        userAPI.getAll("ALL"),
        logsAPI.getAll({}),
      ]);

      const stats = dashRes?.stats || {};
      const users = usersRes?.users || [];
      const logs = (logsRes?.logs || []).slice(0, 20);

      const printContainer = document.createElement("div");
      printContainer.id = "print-report-container";

      printContainer.innerHTML = `
        <div class="print-report">
          <style>
            #print-report-container { position: absolute; left: -9999px; top: -9999px; }
            @media print {
              body > *:not(#print-report-container) { display: none !important; }
              #print-report-container { position: static !important; display: block !important; width: 100% !important; }
            }
            .print-report { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; padding: 24px; line-height: 1.5; background: white; }
            .print-header { border-bottom: 3px solid #1d4ed8; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center; }
            .print-title { font-size: 20px; font-weight: bold; color: #1e3a8a; margin: 0; }
            .print-subtitle { font-size: 12px; color: #64748b; }
            .print-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
            .print-card { border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px; background: #f8fafc; }
            .print-card-label { font-size: 9px; font-weight: bold; text-transform: uppercase; color: #64748b; }
            .print-card-value { font-size: 16px; font-weight: bold; color: #0f172a; margin-top: 4px; }
            .print-section-title { font-size: 14px; font-weight: bold; color: #1e3a8a; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin: 18px 0 10px 0; }
            .print-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
            .print-th { background: #f1f5f9; text-align: left; padding: 7px; font-size: 10px; font-weight: bold; border-bottom: 2px solid #cbd5e1; }
            .print-td { padding: 7px; font-size: 10px; border-bottom: 1px solid #e2e8f0; }
          </style>
          <div class="print-header">
            <div>
              <h1 class="print-title">G.S NYAGATARE — System Administration Report</h1>
              <div class="print-subtitle">Platform Health, Staff Account Directory & Security Audit Summary</div>
            </div>
            <div style="font-size:11px;color:#64748b;text-align:right;">
              Generated: ${new Date().toLocaleDateString()}<br/>
              SMS Gateway: ${stats.smsGatewayStatus || "Connected"}
            </div>
          </div>
          <div class="print-grid">
            <div class="print-card"><div class="print-card-label">Total Staff Accounts</div><div class="print-card-value">${users.length}</div></div>
            <div class="print-card"><div class="print-card-label">School Administrators</div><div class="print-card-value">${users.filter(u => u.role === "CAMPUS_ADMIN").length}</div></div>
            <div class="print-card"><div class="print-card-label">Teachers</div><div class="print-card-value">${users.filter(u => u.role === "TEACHER").length}</div></div>
            <div class="print-card"><div class="print-card-label">Audit Events Logged</div><div class="print-card-value">${logs.length}</div></div>
          </div>
          <h2 class="print-section-title">Registered Staff Accounts</h2>
          <table class="print-table">
            <thead><tr><th class="print-th">Name</th><th class="print-th">Email</th><th class="print-th">Role</th><th class="print-th">Status</th></tr></thead>
            <tbody>
              ${users.map(u => `<tr><td class="print-td">${u.name}</td><td class="print-td">${u.email}</td><td class="print-td">${u.role}</td><td class="print-td">${u.status || "active"}</td></tr>`).join("")}
            </tbody>
          </table>
          <h2 class="print-section-title">Recent Security & Activity Logs</h2>
          <table class="print-table">
            <thead><tr><th class="print-th">Actor</th><th class="print-th">Category</th><th class="print-th">Action</th><th class="print-th">Time</th></tr></thead>
            <tbody>
              ${logs.map(l => `<tr><td class="print-td">${l.user}</td><td class="print-td">${l.category || "SYSTEM"}</td><td class="print-td">${l.action}</td><td class="print-td">${l.time}</td></tr>`).join("")}
            </tbody>
          </table>
        </div>
      `;

      document.body.appendChild(printContainer);
      setTimeout(() => {
        window.print();
        document.body.removeChild(printContainer);
        toast.success("PDF print dialog ready!");
      }, 300);
    } catch (err) {
      toast.error("PDF export failed: " + err.message);
    } finally {
      setIsExportingPDF(false);
    }
  };

  const exportExcel = async () => {
    setIsExportingExcel(true);
    toast.info("Generating CSV spreadsheet for User Accounts & Audit Logs...");
    try {
      const [usersRes, logsRes] = await Promise.all([userAPI.getAll("ALL"), logsAPI.getAll({})]);
      const users = usersRes?.users || [];
      const logs = logsRes?.logs || [];

      const lines = [
        "=== STAFF ACCOUNTS ===",
        ["Name", "Email", "Role", "Status", "Department", "Phone", "Permissions"].map(toCsvCell).join(","),
        ...users.map((u) =>
          [
            u.name,
            u.email,
            u.role,
            u.status || "active",
            u.department || "All",
            u.phone || "",
            (u.permissions || []).join("; "),
          ]
            .map(toCsvCell)
            .join(",")
        ),
        "",
        "=== SYSTEM AUDIT LOGS ===",
        ["Actor", "Role", "Category", "Severity", "Action", "IP", "Timestamp"].map(toCsvCell).join(","),
        ...logs.map((l) =>
          [l.user, l.role, l.category || "SYSTEM", l.severity || "info", l.action, l.ipAddress || "127.0.0.1", l.time]
            .map(toCsvCell)
            .join(",")
        ),
      ];

      const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `GSN_System_Governance_${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success("Spreadsheet (.csv) downloaded!");
    } catch (err) {
      toast.error("CSV export failed: " + err.message);
    } finally {
      setIsExportingExcel(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">System Operations & Audit Reports</h1>
        <p className="text-sm text-muted-foreground">
          Export platform governance packages covering registered staff accounts, access permissions, and security audit logs.
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-border bg-[color:var(--uk-blue)]/5 p-4 text-xs">
        <Info className="h-4 w-4 shrink-0 text-[color:var(--uk-blue)] mt-0.5" />
        <p className="text-muted-foreground leading-relaxed">
          <strong className="text-foreground">Technical Governance Exports:</strong> Reports here track account provisioning, role assignments, gateway status, and security logs. For student attendance and academic performance reports, School Administrators use the school workspace.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-primary">
              <FileText className="h-5 w-5" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">PDF Document</span>
            </div>
            <h3 className="text-base font-bold text-foreground">Platform Governance & Audit Summary</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Printable executive report containing user roster status, SMS/Email gateway health, and recent security events.
            </p>
          </div>
          <button
            onClick={exportPDF}
            disabled={isExportingPDF}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-[color:var(--uk-blue)] px-4 text-xs font-semibold text-white hover:bg-[color:var(--uk-blue)]/90 disabled:opacity-50 cursor-pointer self-end"
          >
            {isExportingPDF ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            Generate PDF Report
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-emerald-600">
              <ShieldCheck className="h-5 w-5" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Spreadsheet Export (.csv)</span>
            </div>
            <h3 className="text-base font-bold text-foreground">User Access & Security Audit Spreadsheet</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Downloadable CSV spreadsheet exporting all School Admin & Teacher accounts, assigned permissions, and audit logs.
            </p>
          </div>
          <button
            onClick={exportExcel}
            disabled={isExportingExcel}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer self-end"
          >
            {isExportingExcel ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            Download CSV (.csv)
          </button>
        </div>
      </div>
    </div>
  );
}
