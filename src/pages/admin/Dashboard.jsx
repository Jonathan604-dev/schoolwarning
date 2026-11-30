import { useState, useEffect, useCallback } from "react";
import {
  Users,
  GraduationCap,
  ShieldAlert,
  BookOpen,
  AlertTriangle,
  ArrowRight,
  HeartHandshake,
  CalendarCheck,
  Award,
  MessageSquare,
} from "lucide-react";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import StatCard from "@/components/shared/StatCard";
import { studentAPI, teacherAPI, moduleAPI, parentAPI, analyticsAPI } from "@/lib/api";

export default function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({
    studentsCount: 0,
    teachersCount: 0,
    classesCount: 0,
    highRiskCount: 0,
    avgAttendance: 0,
    avgGrade: 0,
    repeatedAbsences: 0,
    smsSentTotal: 0,
    engagementRate: 0,
    attendanceLimit: 80,
    gpaWarningLimit: 60,
  });

  const [atRiskStudents, setAtRiskStudents] = useState([]);
  const [recentInterventions, setRecentInterventions] = useState([]);
  const [modules, setModules] = useState([]);

  const loadDashboardData = useCallback(async () => {
    try {
      setLoading(true);
      const [studentsRes, teachersRes, modulesRes, interventionsRes, parentsRes, analyticsRes] = await Promise.all([
        studentAPI.getAll(),
        teacherAPI.getAll().catch(() => ({ success: true, teachers: [] })),
        moduleAPI.getAll().catch(() => ({ success: true, modules: [] })),
        studentAPI.getRecentInterventions().catch(() => ({ success: true, interventions: [] })),
        parentAPI.getAll().catch(() => ({ success: true, parents: [] })),
        analyticsAPI.getDashboard().catch(() => ({ success: false })),
      ]);

      const allStudents = studentsRes?.students || [];
      const allParents = parentsRes?.parents || [];
      const thresholds = analyticsRes?.data?.summary?.thresholds || { attendanceLimit: 80, gpaWarningLimit: 60 };
      const parentSummary = analyticsRes?.data?.summary?.parentEngagement || {};

      const critical = allStudents.filter((s) => s.riskLevel === "High" || s.riskLevel === "Medium");
      const highRisk = allStudents.filter((s) => s.riskLevel === "High").length;
      const repeatedAbs = allStudents.filter((s) => Number(s.attendance) < thresholds.attendanceLimit).length;
      const avgAtt = allStudents.length
        ? Number((allStudents.reduce((a, s) => a + Number(s.attendance || 0), 0) / allStudents.length).toFixed(1))
        : 0;
      const avgGrd = allStudents.length
        ? Number((allStudents.reduce((a, s) => a + Number(s.avgGrade || 0), 0) / allStudents.length).toFixed(1))
        : 0;

      setSummary({
        studentsCount: allStudents.length,
        teachersCount: teachersRes?.teachers?.length || 0,
        classesCount: modulesRes?.modules?.length || 0,
        highRiskCount: highRisk,
        avgAttendance: avgAtt,
        avgGrade: avgGrd,
        repeatedAbsences: repeatedAbs,
        smsSentTotal:
          parentSummary.smsSentTotal ?? allParents.reduce((sum, p) => sum + Number(p.smsSentCount || 0), 0),
        engagementRate: parentSummary.engagementRate ?? 0,
        attendanceLimit: thresholds.attendanceLimit,
        gpaWarningLimit: thresholds.gpaWarningLimit,
      });

      setAtRiskStudents(critical);
      setModules(modulesRes?.modules || []);
      setRecentInterventions(interventionsRes?.interventions || []);
    } catch (err) {
      toast.error("School dashboard load error: " + err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
    const handleSocketChange = () => loadDashboardData();
    window.addEventListener("GSN_db_change", handleSocketChange);
    return () => window.removeEventListener("GSN_db_change", handleSocketChange);
  }, [loadDashboardData]);

  const triggerIntervention = async (studentId, studentName) => {
    try {
      const data = await studentAPI.intervene(studentId, "Head Teacher SMS & Follow-Up", "Escalated by School Administrator (Head Teacher) for parent communication.");
      if (data?.success) {
        toast.success(`Follow-up & parent alert logged for ${studentName}!`);
        loadDashboardData();
      }
    } catch (err) {
      toast.error("Failed to record follow-up: " + err.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            School Administrator (Head Teacher) Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            G.S NYAGATARE school-wide monitoring of attendance, academic performance, early warnings, teacher follow-ups, and parent engagement.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/admin/parents"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-accent"
          >
            <HeartHandshake className="h-3.5 w-3.5 text-primary" /> Parents & Engagement
          </Link>
          <Link
            to="/admin/campus"
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Warning Thresholds: {summary.attendanceLimit}% / {summary.gpaWarningLimit}%
          </Link>
        </div>
      </div>

      {/* Primary School KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={GraduationCap} label="Registered Students" value={summary.studentsCount} accent="primary" />
        <StatCard icon={Users} label="Teaching Staff" value={summary.teachersCount} accent="secondary" />
        <StatCard icon={BookOpen} label="Classes & Subjects" value={summary.classesCount} accent="success" />
        <StatCard icon={ShieldAlert} label="High-Risk Warnings" value={summary.highRiskCount} accent="danger" />
      </div>

      {/* School Attendance, Academic & Parent Engagement Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600">
            <CalendarCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase text-muted-foreground">School Avg Attendance</div>
            <div className="text-lg font-bold text-foreground">{summary.avgAttendance}%</div>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600">
            <Award className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase text-muted-foreground">School Avg Marks</div>
            <div className="text-lg font-bold text-foreground">{summary.avgGrade}%</div>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase text-muted-foreground">Repeated Absences (&lt;{summary.attendanceLimit}%)</div>
            <div className="text-lg font-bold text-foreground">{summary.repeatedAbsences} learners</div>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-purple-500/10 text-purple-600">
            <MessageSquare className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase text-muted-foreground">Parent Engagement</div>
            <div className="text-lg font-bold text-foreground">{summary.engagementRate}% ({summary.smsSentTotal} SMS)</div>
          </div>
        </div>
      </div>

      {/* Early-Warning Students + Class Academic Overview */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="text-sm font-bold text-foreground">Students Requiring Early-Warning Review</h2>
            <Link to="/admin/analysis" className="text-xs font-semibold text-primary hover:underline flex items-center gap-1">
              Review Warnings <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="space-y-2.5">
            {!loading && atRiskStudents.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">No active early warnings at this time.</p>
            ) : (
              atRiskStudents.slice(0, 5).map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-lg border border-border bg-background p-3 gap-3">
                  <div>
                    <div className="text-xs font-bold text-foreground">{s.name} ({s.level})</div>
                    <div className="text-[11px] text-muted-foreground">
                      Attendance: {s.attendance}% • Avg Marks: {s.avgGrade}% • Parent: {s.parentName || "Linked Guardian"}
                    </div>
                  </div>
                  <button
                    onClick={() => triggerIntervention(s.id, s.name)}
                    className="rounded-md bg-primary px-3 py-1.5 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer shrink-0"
                  >
                    Follow Up
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Academic Performance Across Classes */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="text-sm font-bold text-foreground">Performance Across Classes & Subjects</h2>
            <Link to="/admin/modules" className="text-xs font-semibold text-primary hover:underline flex items-center gap-1">
              Manage Classes <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="space-y-2.5">
            {modules.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">No classes or subjects configured.</p>
            ) : (
              modules.slice(0, 5).map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-lg border border-border bg-background p-3 text-xs">
                  <div>
                    <div className="font-bold text-foreground">{m.name} ({m.level})</div>
                    <div className="text-[11px] text-muted-foreground">Teacher: {m.teacherName || "Unassigned"} • {m.enrolled} students</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-foreground">Marks: {m.avgGrade}%</div>
                    <div className="text-[11px] text-muted-foreground">Attendance: {m.avgAttendance}%</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Teacher Follow-Up Activities */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h2 className="text-sm font-bold text-foreground">Recent Teacher & Head Teacher Follow-Up Activities</h2>
          <Link to="/admin/reports" className="text-xs font-semibold text-primary hover:underline">
            Generate School Report →
          </Link>
        </div>
        <div className="divide-y divide-border/60">
          {recentInterventions.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">No follow-up interventions logged yet.</p>
          ) : (
            recentInterventions.slice(0, 5).map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div>
                  <span className="font-bold text-foreground">{inv.studentName}</span> —{" "}
                  <span className="text-primary font-semibold">{inv.type}</span>
                  <p className="text-[11px] text-muted-foreground">{inv.note}</p>
                </div>
                <span className="text-[11px] text-muted-foreground">{inv.date} • {inv.status}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
