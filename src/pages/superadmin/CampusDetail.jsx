import { useState, useEffect, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import {
  Building2,
  Users,
  BookOpen,
  ShieldAlert,
  User,
  Mail,
  Phone,
  ArrowLeft,
  GraduationCap,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { campusAPI, studentAPI, teacherAPI, moduleAPI, userAPI } from "@/lib/api";

export default function CampusDetail() {
  const { id } = useParams();
  const [loading, setLoading] = useState(true);
  const [campus, setCampus] = useState(null);
  const [adminUser, setAdminUser] = useState(null);
  const [stats, setStats] = useState({
    studentCount: 0,
    teacherCount: 0,
    moduleCount: 0,
    highRiskCount: 0,
    flaggedStudents: [],
  });

  const loadCampusData = useCallback(async () => {
    setLoading(true);
    try {
      const [campRes, stuRes, teachRes, modRes, usrRes] = await Promise.all([
        campusAPI.getAll().catch(() => ({ campuses: [] })),
        studentAPI.getAll().catch(() => ({ students: [] })),
        teacherAPI.getAll().catch(() => ({ teachers: [] })),
        moduleAPI.getAll().catch(() => ({ modules: [] })),
        userAPI.getAll("CAMPUS_ADMIN").catch(() => ({ users: [] })),
      ]);

      const foundCampus =
        (campRes?.campuses || []).find((c) => c.id === id) ||
        (campRes?.campuses || [])[0] ||
        null;
      const students = stuRes?.students || [];
      const teachers = teachRes?.teachers || [];
      const modules = modRes?.modules || [];
      const admins = usrRes?.users || [];

      const matchedAdmin =
        admins.find((a) => a.id === foundCampus?.adminId) || admins[0] || null;

      setCampus(foundCampus);
      setAdminUser(matchedAdmin);
      setStats({
        studentCount: students.length,
        teacherCount: teachers.length,
        moduleCount: modules.length,
        highRiskCount: students.filter((s) => s.riskLevel === "High").length,
        flaggedStudents: students
          .filter((s) => s.riskLevel !== "Low")
          .slice(0, 8),
      });
    } catch (err) {
      toast.error(err?.message || "Failed to load campus details.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadCampusData();
    const onDbChange = () => loadCampusData();
    window.addEventListener("GSN_db_change", onDbChange);
    return () => window.removeEventListener("GSN_db_change", onDbChange);
  }, [loadCampusData]);

  if (loading && !campus) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-9 w-36 rounded bg-muted" />
        <div className="h-28 rounded-2xl bg-muted" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-muted" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/superadmin/campuses"
          className="inline-flex h-8 items-center gap-1.5 rounded border border-border bg-card px-3 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Campuses
        </Link>
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-muted-foreground uppercase font-mono">
            ID: {campus?.id || id}
          </span>
          <button
            type="button"
            onClick={loadCampusData}
            className="inline-flex h-8 items-center gap-1 rounded border border-border bg-card px-2.5 text-xs font-semibold hover:bg-muted cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-1.5 bg-[color:var(--uk-blue)]/5 border border-[color:var(--uk-blue)]/10 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <Building2 className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">
            {campus?.name || "School Campus"}
          </h1>
        </div>
        <p className="text-xs text-muted-foreground">
          Location: <strong className="text-foreground">{campus?.location || "—"}</strong> &bull; Campus Code:{" "}
          <span className="font-mono font-bold text-primary">{campus?.code || "—"}</span>
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <GraduationCap className="h-5.5 w-5.5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
              Total Students
            </span>
            <span className="text-lg font-black text-foreground">{stats.studentCount}</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <Users className="h-5.5 w-5.5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
              Faculty Teachers
            </span>
            <span className="text-lg font-black text-foreground">{stats.teacherCount}</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <BookOpen className="h-5.5 w-5.5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
              Active Classes
            </span>
            <span className="text-lg font-black text-foreground">{stats.moduleCount}</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <ShieldAlert className="h-5.5 w-5.5 text-[color:var(--risk-high)]" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
              High Risk Flagged
            </span>
            <span className="text-lg font-black text-[color:var(--risk-high)]">
              {stats.highRiskCount} Students
            </span>
          </div>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <User className="h-5 w-5 text-primary" />
            <h3 className="text-sm font-bold text-foreground">
              School Administrator (Head Teacher)
            </h3>
          </div>

          {adminUser ? (
            <>
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary text-base font-extrabold shrink-0">
                  {adminUser.name?.[0] || "A"}
                </div>
                <div>
                  <h4 className="text-sm font-bold text-foreground leading-snug">
                    {adminUser.name}
                  </h4>
                  <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider bg-[color:var(--risk-low)]/10 text-[color:var(--risk-low)] mt-0.5">
                    {adminUser.status || "active"}
                  </span>
                </div>
              </div>

              <div className="border-t border-border/60 pt-4 space-y-3 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-primary shrink-0" />
                  <span className="truncate">{adminUser.email}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-primary shrink-0" />
                  <span>{adminUser.phone || "—"}</span>
                </div>
              </div>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">No campus administrator assigned.</p>
          )}
        </div>

        <div className="md:col-span-2 rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h3 className="text-sm font-bold text-foreground">
              Flagged Students ({stats.flaggedStudents.length})
            </h3>
            <Link
              to="/superadmin/reports"
              className="text-xs font-semibold text-primary hover:underline"
            >
              View System Reports &rarr;
            </Link>
          </div>

          {stats.flaggedStudents.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              No early-warning flags recorded for students in this campus.
            </div>
          ) : (
            <div className="divide-y divide-border text-xs">
              {stats.flaggedStudents.map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-foreground">{s.name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {s.regNo || s.id} &bull; {s.courseCode || s.level}
                    </div>
                  </div>
                  <span className="rounded-full bg-red-500/15 px-2.5 py-0.5 text-[10px] font-bold text-red-600">
                    {s.riskLevel} Risk
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
