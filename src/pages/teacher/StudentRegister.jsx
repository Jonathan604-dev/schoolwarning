import { useEffect, useState, useMemo, useCallback } from "react";
import {
  UserPlus,
  User,
  Calendar,
  BookOpen,
  Users,
  Phone,
  Mail,
  MapPin,
  CheckCircle2,
  Loader2,
  ArrowRight,
  RefreshCw,
  Wifi,
  WifiOff,
  Search,
  Eye,
} from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useModuleStore } from "@/stores/moduleStore";
import { useStudentStore } from "@/stores/studentStore";
import { socket } from "@/lib/socket";

const CLASS_LEVELS = [
  "Senior 1",
  "Senior 2",
  "Senior 3",
  "Senior 4",
  "Senior 5",
  "Senior 6",
  "Primary 1",
  "Primary 2",
  "Primary 3",
  "Primary 4",
  "Primary 5",
  "Primary 6",
];

const createInitialForm = () => ({
  name: "",
  dateOfBirth: "",
  years: String(new Date().getFullYear()),
  level: "Senior 1",
  fatherName: "",
  fatherPhone: "",
  fatherEmail: "",
  motherName: "",
  motherPhone: "",
  motherEmail: "",
  email: "",
  district: "",
  sector: "",
  cell: "",
  village: "",
  moduleId: "",
  regNo: "",
});

function SidebarPanelSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-label="Loading classes and student roster">
      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        <div className="h-11 bg-muted/60" />
        <div className="p-4 space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="flex justify-between items-center">
              <div className="space-y-1.5">
                <div className="h-3.5 w-36 rounded bg-muted" />
                <div className="h-2.5 w-20 rounded bg-muted" />
              </div>
              <div className="h-5 w-16 rounded-full bg-muted" />
            </div>
          ))}
        </div>
      </div>
      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        <div className="h-11 bg-muted/60" />
        <div className="p-4 space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="space-y-1.5">
              <div className="h-3.5 w-44 rounded bg-muted" />
              <div className="h-2.5 w-32 rounded bg-muted" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function StudentRegister() {
  const {
    modules,
    fetchModules,
    loading: modulesLoading,
    refreshing: modulesRefreshing,
  } = useModuleStore();
  const {
    students,
    fetchStudents,
    addStudent,
    loading: studentsLoading,
    refreshing: studentsRefreshing,
  } = useStudentStore();

  const [form, setForm] = useState(createInitialForm);
  const [submitting, setSubmitting] = useState(false);
  const [lastCreated, setLastCreated] = useState(null);
  const [recentSearch, setRecentSearch] = useState("");
  const [socketConnected, setSocketConnected] = useState(() => Boolean(socket.connected));

  const syncLive = useCallback(
    ({ silent = true, bustCache = true } = {}) => {
      fetchModules({ silent, bustCache });
      fetchStudents({ silent, bustCache });
    },
    [fetchModules, fetchStudents]
  );

  useEffect(() => {
    fetchModules();
    fetchStudents();

    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    const onDbChange = (e) => {
      const t = e?.detail?.type;
      if (t === "module_change" || t === "student_change" || t === "parent_change") {
        syncLive({ silent: true, bustCache: true });
      }
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    window.addEventListener("GSN_db_change", onDbChange);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      window.removeEventListener("GSN_db_change", onDbChange);
    };
  }, [fetchModules, fetchStudents, syncLive]);

  useEffect(() => {
    if (!form.moduleId && modules.length > 0) {
      const firstMod = modules[0];
      setForm((prev) => ({
        ...prev,
        moduleId: firstMod.id,
        level: firstMod.level || prev.level,
      }));
    }
  }, [modules, form.moduleId]);

  const handleClassChange = (modId) => {
    const selected = modules.find((m) => m.id === modId);
    setForm((prev) => ({
      ...prev,
      moduleId: modId,
      level: selected?.level || prev.level,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim()) {
      toast.error("Student full name and student email are required.");
      return;
    }
    if (!form.dateOfBirth) {
      toast.error("Please select the student's date of birth.");
      return;
    }
    if (!form.fatherName.trim() && !form.motherName.trim()) {
      toast.error("Please enter Father's and Mother's names.");
      return;
    }
    if (!form.fatherPhone.trim() && !form.motherPhone.trim()) {
      toast.error("Please enter at least one parent phone number (Father or Mother) for SMS alerts.");
      return;
    }
    if (!form.moduleId) {
      toast.error("Please select or create a class before assigning a student.");
      return;
    }

    setSubmitting(true);
    try {
      const selectedClass = modules.find((m) => m.id === form.moduleId);
      const res = await addStudent({
        name: form.name.trim(),
        dateOfBirth: form.dateOfBirth,
        years: form.years.trim(),
        academicYear: form.years.trim(),
        level: form.level,
        department: selectedClass?.department || "Mathematics & Sciences",
        fatherName: form.fatherName.trim(),
        fatherPhone: form.fatherPhone.trim(),
        fatherEmail: form.fatherEmail.trim(),
        motherName: form.motherName.trim(),
        motherPhone: form.motherPhone.trim(),
        motherEmail: form.motherEmail.trim(),
        email: form.email.trim(),
        district: form.district.trim(),
        sector: form.sector.trim(),
        cell: form.cell.trim(),
        village: form.village.trim(),
        moduleId: form.moduleId,
        regNo: form.regNo.trim() || undefined,
      });

      if (res?.success && res.student) {
        setLastCreated(res.student);
        toast.success(
          `${res.student.name} registered! Reg No: ${res.student.regNo} • ID: ${res.student.id}`
        );
        setForm((prev) => ({
          ...createInitialForm(),
          moduleId: prev.moduleId,
          level: prev.level,
        }));
        fetchModules({ silent: true, bustCache: true });
      } else {
        toast.error(res?.error || "Failed to register student.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const filteredRecent = useMemo(() => {
    const q = recentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        (s.name || "").toLowerCase().includes(q) ||
        (s.regNo || "").toLowerCase().includes(q) ||
        (s.id || "").toLowerCase().includes(q) ||
        (s.village || "").toLowerCase().includes(q) ||
        (s.district || "").toLowerCase().includes(q)
    );
  }, [students, recentSearch]);

  const isSidebarLoading =
    (modulesLoading && modules.length === 0) || (studentsLoading && students.length === 0);
  const isSyncing = modulesRefreshing || studentsRefreshing;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Student Register</h1>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                socketConnected
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {socketConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {socketConnected ? "Live Sync" : "Offline"}
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Register learners with real details, both parents&apos; info, home location, and assign directly to your class.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => syncLive({ silent: true, bustCache: true })}
            disabled={isSyncing}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-accent cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`} /> Refresh
          </button>

          <Link
            to="/teacher/student-performance"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-4 text-xs font-semibold text-foreground hover:bg-accent"
          >
            View Class-by-Class Rosters <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Registration Success Receipt */}
      {lastCreated && (
        <div className="rounded-xl border border-secondary/30 bg-secondary/10 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-secondary shrink-0 mt-0.5" />
            <div className="text-xs space-y-0.5">
              <div className="font-bold text-foreground">
                Student Registered: {lastCreated.name}
              </div>
              <div className="text-muted-foreground">
                Reg No: <strong className="font-mono text-primary">{lastCreated.regNo}</strong> &bull; Student ID:{" "}
                <strong className="font-mono text-foreground">{lastCreated.id}</strong> &bull; Class:{" "}
                <strong className="text-foreground">{lastCreated.level}</strong>
              </div>
            </div>
          </div>
          <Link
            to={`/teacher/student-performance/${lastCreated.id}`}
            className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline shrink-0"
          >
            Open Student Profile <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left: Full Registration Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 rounded-2xl border border-border bg-card shadow-sm overflow-hidden"
        >
          <div className="bg-[#08439E] text-white px-6 py-4 flex items-center gap-2.5">
            <UserPlus className="h-5 w-5" />
            <div>
              <h2 className="text-base font-bold">New Student Registration Form</h2>
              <p className="text-[11px] text-blue-100/90">
                Complete learner bio, parents/guardians, residential location, and class assignment
              </p>
            </div>
          </div>

          <div className="p-6 space-y-6">
            {/* Section 1 */}
            <div className="space-y-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-primary flex items-center gap-2 border-b border-border pb-2">
                <User className="h-4 w-4 text-secondary" /> 1. Student Identity &amp; Class Assignment
              </h3>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Student Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Mugisha Jean Claude"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Date of Birth *
                  </label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                    <input
                      type="date"
                      required
                      value={form.dateOfBirth}
                      onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                      className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Years / Academic Year *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 2026"
                    value={form.years}
                    onChange={(e) => setForm({ ...form, years: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Class Year / Level *
                  </label>
                  <select
                    value={form.level}
                    onChange={(e) => setForm({ ...form, level: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    {CLASS_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Assign to Class *
                  </label>
                  <div className="relative">
                    <BookOpen className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                    <select
                      required
                      disabled={modulesLoading && modules.length === 0}
                      value={form.moduleId}
                      onChange={(e) => handleClassChange(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none disabled:opacity-60"
                    >
                      {modulesLoading && modules.length === 0 ? (
                        <option value="">Loading classes...</option>
                      ) : modules.length === 0 ? (
                        <option value="">No classes yet — create under My Classes</option>
                      ) : (
                        modules.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.code} — {m.name} ({m.level})
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Registration Number (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="Auto-generated (GSN-2026-...)"
                    value={form.regNo}
                    onChange={(e) => setForm({ ...form, regNo: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Both Parents Phone Numbers & Emails */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-secondary flex items-center gap-2">
                  <Users className="h-4 w-4 text-primary" /> 2. Parents Contact Information (SMS &amp; Email Alerts)
                </h3>
                <span className="text-[11px] text-muted-foreground">
                  Both parents receive SMS &amp; Email notifications for any student issue
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {/* Father Block */}
                <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-primary block">
                    Father / Male Guardian
                  </span>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1">
                      Father&apos;s Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Habimana Jean Bosco"
                      value={form.fatherName}
                      onChange={(e) => setForm({ ...form, fatherName: e.target.value })}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1">
                      Father Phone Number *
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                      <input
                        type="tel"
                        required
                        placeholder="+250 788 ..."
                        value={form.fatherPhone}
                        onChange={(e) => setForm({ ...form, fatherPhone: e.target.value })}
                        className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1">
                      Father Email
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                      <input
                        type="email"
                        placeholder="father@example.com"
                        value={form.fatherEmail}
                        onChange={(e) => setForm({ ...form, fatherEmail: e.target.value })}
                        className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Mother Block */}
                <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-secondary block">
                    Mother / Female Guardian
                  </span>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1">
                      Mother&apos;s Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Mukamana Jeanne"
                      value={form.motherName}
                      onChange={(e) => setForm({ ...form, motherName: e.target.value })}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1">
                      Mother Phone Number *
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                      <input
                        type="tel"
                        required
                        placeholder="+250 788 ..."
                        value={form.motherPhone}
                        onChange={(e) => setForm({ ...form, motherPhone: e.target.value })}
                        className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1">
                      Mother Email
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                      <input
                        type="email"
                        placeholder="mother@example.com"
                        value={form.motherEmail}
                        onChange={(e) => setForm({ ...form, motherEmail: e.target.value })}
                        className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Student Email */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Student Email *
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                    <input
                      type="email"
                      required
                      placeholder="student.name@student.gsnyagatare.rw"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Section 3 */}
            <div className="space-y-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-primary flex items-center gap-2 border-b border-border pb-2">
                <MapPin className="h-4 w-4 text-secondary" /> 3. Home Address (Rwanda Location)
              </h3>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    District *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Nyagatare"
                    value={form.district}
                    onChange={(e) => setForm({ ...form, district: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Sector *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Nyagatare"
                    value={form.sector}
                    onChange={(e) => setForm({ ...form, sector: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Cell *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Nyagatare"
                    value={form.cell}
                    onChange={(e) => setForm({ ...form, cell: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Village *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Nyagatare II"
                    value={form.village}
                    onChange={(e) => setForm({ ...form, village: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-border">
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...createInitialForm(),
                    moduleId: modules[0]?.id || "",
                    level: modules[0]?.level || "Senior 1",
                  })
                }
                className="rounded-lg border border-border px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-accent cursor-pointer"
              >
                Reset Form
              </button>
              <button
                type="submit"
                disabled={submitting || modules.length === 0}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#059669] px-6 text-xs font-bold text-white hover:bg-[#059669]/90 disabled:opacity-60 shadow-sm cursor-pointer"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                Register Student
              </button>
            </div>
          </div>
        </form>

        {/* Right: Real Classes & Registered Students */}
        <div className="lg:col-span-4 space-y-4">
          {isSidebarLoading ? (
            <SidebarPanelSkeleton />
          ) : (
            <>
              <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
                <div className="bg-[#059669] text-white px-5 py-3.5 flex items-center justify-between">
                  <h2 className="text-sm font-bold">My Classes ({modules.length})</h2>
                  <Link to="/teacher/my-classes" className="text-[11px] font-semibold underline">
                    Manage Classes
                  </Link>
                </div>
                <div className="divide-y divide-border p-4 space-y-2">
                  {modules.length === 0 ? (
                    <div className="text-xs text-muted-foreground py-3 space-y-2">
                      <p>Create a class first in My Classes before registering learners.</p>
                      <Link
                        to="/teacher/my-classes"
                        className="inline-flex items-center gap-1 font-bold text-primary hover:underline"
                      >
                        Go to My Classes <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  ) : (
                    modules.map((m) => (
                      <div
                        key={m.id}
                        className="pt-2 first:pt-0 flex items-center justify-between text-xs gap-2"
                      >
                        <Link to={`/teacher/my-classes/${m.id}`} className="group min-w-0">
                          <div className="font-bold text-foreground group-hover:text-primary truncate">
                            {m.code} &mdash; {m.name}
                          </div>
                          <div className="text-[11px] text-muted-foreground">{m.level}</div>
                        </Link>
                        <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary shrink-0">
                          {m.enrolled || 0} {m.enrolled === 1 ? "student" : "students"}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
                <div className="bg-[#08439E] text-white px-5 py-3.5 flex items-center justify-between">
                  <h2 className="text-sm font-bold">Registered Students ({students.length})</h2>
                  <Link to="/teacher/student-performance" className="text-[11px] font-semibold underline">
                    Class Rosters
                  </Link>
                </div>
                <div className="p-3 border-b border-border bg-muted/20">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                    <input
                      type="text"
                      placeholder="Filter by name, Reg No, or location..."
                      value={recentSearch}
                      onChange={(e) => setRecentSearch(e.target.value)}
                      className="w-full rounded-md border border-border bg-background py-1.5 pl-8 pr-2.5 text-[11px] text-foreground focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>
                <div className="divide-y divide-border p-4 max-h-96 overflow-y-auto">
                  {filteredRecent.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-4 text-center">
                      No matching registered students.
                    </p>
                  ) : (
                    filteredRecent.slice(0, 8).map((s) => (
                      <div key={s.id} className="py-2.5 first:pt-0 last:pb-0 text-xs flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-foreground truncate">{s.name}</span>
                            <span className="font-mono text-[10px] font-bold text-primary">
                              {s.regNo}
                            </span>
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {s.level} &bull; {s.courseCode || "Assigned Class"}
                            {s.village || s.district
                              ? ` • ${[s.village, s.cell, s.sector, s.district].filter(Boolean).join(", ")}`
                              : ""}
                          </div>
                        </div>
                        <Link
                          to={`/teacher/student-performance/${s.id}`}
                          className="p-1.5 rounded border border-border text-muted-foreground hover:text-primary shrink-0"
                          title="View Student Profile"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
