import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Building2, Users, BookOpen, ShieldAlert, User, Mail, Phone, ArrowLeft, GraduationCap } from "lucide-react";

export default function CampusDetail() {
  const { id } = useParams();

  // Mock campus data resolved by ID
  const [campus] = useState({
    id: id || "c1",
    name: "G.S NYAGATARE Main School",
    code: "GSN-01",
    address: "Nyagatare Sector, Nyagatare District",
    studentCount: 345,
    teacherCount: 18,
    moduleCount: 12,
    highRiskCount: 8,
    admin: {
      name: "Jean Bosco",
      email: "jean.bosco@admin.gsnyagatare.rw",
      phone: "+250 788 456 789",
      status: "active",
    },
    students: [
      { id: 1, name: "David Mugisha", email: "david@student.gsnyagatare.rw", risk: 88 },
      { id: 2, name: "Olivier Rukundo", email: "olivier@student.gsnyagatare.rw", risk: 72 },
    ]
  });

  return (
    <div className="space-y-6">
      {/* Header back navigation button */}
      <div className="flex items-center justify-between">
        <Link
          to="/superadmin/campuses"
          className="inline-flex h-8 items-center gap-1.5 rounded border border-border bg-card px-3 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Campuses
        </Link>
        <span className="text-xs font-bold text-muted-foreground uppercase font-mono">ID: {campus.id}</span>
      </div>

      {/* Main title panel */}
      <div className="flex flex-col gap-1.5 bg-[color:var(--uk-blue)]/5 border border-[color:var(--uk-blue)]/10 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <Building2 className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">{campus.name}</h1>
        </div>
        <p className="text-xs text-muted-foreground">
          Physical site registry • Located at **{campus.address}** • Campus Code: <span className="font-mono font-bold text-primary">{campus.code || "N/A"}</span>
        </p>
      </div>

      {/* Stats grids */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <GraduationCap className="h-5.5 w-5.5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">Total Students</span>
            <span className="text-lg font-black text-foreground">{campus.studentCount}</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <Users className="h-5.5 w-5.5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">Faculty Teachers</span>
            <span className="text-lg font-black text-foreground">{campus.teacherCount}</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <BookOpen className="h-5.5 w-5.5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">Active Modules</span>
            <span className="text-lg font-black text-foreground">{campus.moduleCount}</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <ShieldAlert className="h-5.5 w-5.5 text-[color:var(--risk-high)]" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">High Risks flagged</span>
            <span className="text-lg font-black text-[color:var(--risk-high)]">{campus.highRiskCount} Students</span>
          </div>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Left Side: Designated Administrator Card */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <User className="h-5 w-5 text-primary" />
            <h3 className="text-sm font-bold text-foreground">School Administrator (Head Teacher)</h3>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary text-base font-extrabold shrink-0">
              {campus.admin.name?.[0] || "A"}
            </div>
            <div>
              <h4 className="text-sm font-bold text-foreground leading-snug">{campus.admin.name}</h4>
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider bg-[color:var(--risk-low)]/10 text-[color:var(--risk-low)] mt-0.5`}>
                {campus.admin.status}
              </span>
            </div>
          </div>

          <div className="border-t border-border/60 pt-4 space-y-3 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-primary shrink-0" />
              <span className="truncate">{campus.admin.email}</span>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-primary shrink-0" />
              <span>{campus.admin.phone}</span>
            </div>
          </div>
        </div>

        {/* Right Side: Local At-Risk rosters */}
        <div className="md:col-span-2 rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <ShieldAlert className="h-5 w-5 text-[color:var(--risk-high)]" />
            <h3 className="text-sm font-bold text-foreground">Local At-Risk Student Registry</h3>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border text-xs">
              <thead className="bg-muted/30">
                <tr className="text-left uppercase text-[10px] tracking-wider text-muted-foreground">
                  <th className="px-3 py-2 font-semibold">Student Name</th>
                  <th className="px-3 py-2 font-semibold">Registered Email</th>
                  <th className="px-3 py-2 text-center font-semibold">AI Risk Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-card">
                {campus.students.map((st) => (
                  <tr key={st.id} className="hover:bg-accent/20 transition-colors">
                    <td className="px-3 py-3 font-semibold text-foreground">{st.name}</td>
                    <td className="px-3 py-3 text-muted-foreground">{st.email}</td>
                    <td className="px-3 py-3 text-center">
                      <span className="inline-flex items-center justify-center rounded px-2 py-0.5 text-[10px] font-bold bg-[color:var(--risk-high)]/10 text-[color:var(--risk-high)]">
                        {st.risk}% Risk
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
