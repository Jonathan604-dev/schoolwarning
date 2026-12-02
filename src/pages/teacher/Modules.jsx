import { useEffect, useState, useMemo } from "react";
import {
  BookOpen,
  Users,
  Calendar,
  Award,
  ShieldAlert,
  ArrowRight,
  Plus,
  X,
  Trash2,
  Loader2,
  Eye,
  Edit2,
  Search,
  RefreshCw,
  Wifi,
  WifiOff,
  UserPlus,
} from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useModuleStore } from "@/stores/moduleStore";
import { useAuthStore } from "@/stores/authStore";
import { departmentAPI } from "@/lib/api";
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

function ModulesSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Loading classes">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 rounded-xl border border-border bg-card p-4 space-y-3">
            <div className="h-3 w-24 rounded bg-muted" />
            <div className="h-7 w-14 rounded bg-muted" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-56 rounded-xl border border-border bg-card p-5 space-y-4">
            <div className="flex justify-between">
              <div className="h-5 w-20 rounded bg-muted" />
              <div className="h-5 w-16 rounded-full bg-muted" />
            </div>
            <div className="h-5 w-44 rounded bg-muted" />
            <div className="h-3 w-36 rounded bg-muted" />
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-border">
              <div className="h-8 rounded bg-muted" />
              <div className="h-8 rounded bg-muted" />
              <div className="h-8 rounded bg-muted" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Modules() {
  const { modules, fetchModules, addModule, updateModule, deleteModule, loading, refreshing } =
    useModuleStore();
  const user = useAuthStore((s) => s.user);

  const [departments, setDepartments] = useState([]);
  const [search, setSearch] = useState("");
  const [levelFilter, setLevelFilter] = useState("all");
  const [socketConnected, setSocketConnected] = useState(() => Boolean(socket.connected));

  // Modal state (handles both Create and Edit)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingModuleId, setEditingModuleId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    code: "",
    name: "",
    department: user?.department || "Mathematics & Sciences",
    level: "Senior 1",
    semester: "Term 2 2026",
    maxCat: 40,
    maxExam: 60,
  });

  useEffect(() => {
    fetchModules();
    departmentAPI
      .getAll()
      .then((res) => {
        if (res?.success && Array.isArray(res.departments)) {
          setDepartments(res.departments.map((d) => d.name));
        }
      })
      .catch(() => {});

    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    const onDbChange = (e) => {
      const type = e?.detail?.type;
      if (type === "module_change" || type === "student_change" || type === "department_change") {
        fetchModules({ silent: true, bustCache: true });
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
  }, [fetchModules]);

  const departmentOptions = useMemo(() => {
    const fromModules = modules.map((m) => m.department).filter(Boolean);
    const base = user?.department ? [user.department] : [];
    return Array.from(new Set([...departments, ...fromModules, ...base]));
  }, [departments, modules, user?.department]);

  const openCreateModal = () => {
    setEditingModuleId(null);
    setFormData({
      code: "",
      name: "",
      department: user?.department || departmentOptions[0] || "Mathematics & Sciences",
      level: "Senior 1",
      semester: "Term 2 2026",
      maxCat: 40,
      maxExam: 60,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (m) => {
    setEditingModuleId(m.id);
    setFormData({
      code: m.code || "",
      name: m.name || "",
      department: m.department || user?.department || "",
      level: m.level || "Senior 1",
      semester: m.semester || "Term 2 2026",
      maxCat: Number(m.maxCat || 40),
      maxExam: Number(m.maxExam || 60),
    });
    setIsModalOpen(true);
  };

  const handleSaveClass = async (e) => {
    e.preventDefault();
    if (!formData.code.trim() || !formData.name.trim()) {
      toast.error("Please provide both a class/subject code and name.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        code: formData.code.trim().toUpperCase(),
        name: formData.name.trim(),
        department: formData.department.trim() || "Mathematics & Sciences",
        level: formData.level,
        semester: formData.semester.trim() || "Term 2 2026",
        maxCat: Number(formData.maxCat) || 40,
        maxExam: Number(formData.maxExam) || 60,
      };

      const res = editingModuleId
        ? await updateModule(editingModuleId, payload)
        : await addModule(payload);

      if (res.success) {
        toast.success(
          editingModuleId
            ? `Class "${payload.code} — ${payload.name}" updated!`
            : `Class "${payload.code} — ${payload.name}" created!`
        );
        setIsModalOpen(false);
      } else {
        toast.error(res.error || "Failed to save class.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteClass = async (m) => {
    if (!window.confirm(`Remove class "${m.code} — ${m.name}"?`)) return;
    const res = await deleteModule(m.id);
    if (res.success) {
      toast.success(`Class "${m.code}" removed.`);
    } else {
      toast.error(res.error || "Could not remove class.");
    }
  };

  const availableLevels = useMemo(() => {
    return Array.from(new Set(modules.map((m) => m.level).filter(Boolean)));
  }, [modules]);

  const filteredModules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return modules.filter((m) => {
      const matchesSearch =
        !q ||
        (m.code || "").toLowerCase().includes(q) ||
        (m.name || "").toLowerCase().includes(q) ||
        (m.department || "").toLowerCase().includes(q) ||
        (m.level || "").toLowerCase().includes(q);
      const matchesLevel = levelFilter === "all" || m.level === levelFilter;
      return matchesSearch && matchesLevel;
    });
  }, [modules, search, levelFilter]);

  // Real aggregated metrics across teacher's classes
  const totalEnrolled = useMemo(
    () => modules.reduce((acc, m) => acc + Number(m.enrolled || 0), 0),
    [modules]
  );
  const totalAtRisk = useMemo(
    () => modules.reduce((acc, m) => acc + Number(m.atRisk || 0), 0),
    [modules]
  );
  const classesWithStudents = useMemo(
    () => modules.filter((m) => Number(m.enrolled || 0) > 0),
    [modules]
  );
  const overallAvgAtt = classesWithStudents.length
    ? Number(
        (
          classesWithStudents.reduce((acc, m) => acc + Number(m.avgAttendance || 0), 0) /
          classesWithStudents.length
        ).toFixed(1)
      )
    : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              My Classes &amp; Subjects
            </h1>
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
            Create, edit, and manage your live school classes, attendance, marks, and enrolled learners.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fetchModules({ silent: true, bustCache: true })}
            disabled={refreshing}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-accent cursor-pointer disabled:opacity-60"
            title="Refresh classes from database"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground hover:bg-primary/90 shadow-sm cursor-pointer transition-all"
          >
            <Plus className="h-4 w-4" /> Create Class
          </button>

          <Link
            to="/teacher/reports"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-4 text-xs font-semibold text-foreground hover:bg-accent"
          >
            Export Class Reports <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {loading && modules.length === 0 ? (
        <ModulesSkeleton />
      ) : (
        <>
          {/* Live KPI Row */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <span className="text-xs font-semibold text-muted-foreground">Active Classes</span>
              <div className="mt-1.5 text-2xl font-extrabold text-primary">{modules.length}</div>
            </div>
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <span className="text-xs font-semibold text-muted-foreground">Total Enrolled Students</span>
              <div className="mt-1.5 text-2xl font-extrabold text-secondary">{totalEnrolled}</div>
            </div>
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <span className="text-xs font-semibold text-muted-foreground">Avg Class Attendance</span>
              <div className="mt-1.5 text-2xl font-extrabold text-foreground">
                {overallAvgAtt !== null ? `${overallAvgAtt}%` : "—"}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <span className="text-xs font-semibold text-muted-foreground">High-Risk Alerts</span>
              <div className="mt-1.5 text-2xl font-extrabold text-[color:var(--risk-high)]">
                {totalAtRisk}
              </div>
            </div>
          </div>

          {/* Search & Level Filter */}
          <div className="rounded-xl border border-border bg-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search classes by code, subject, level, or department..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value)}
                className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="all">All Class Levels ({modules.length})</option>
                {availableLevels.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
              <Link
                to="/teacher/student-register"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-secondary px-3 text-xs font-bold text-secondary-foreground hover:bg-secondary/90"
              >
                <UserPlus className="h-3.5 w-3.5" /> Register Student
              </Link>
            </div>
          </div>

          {/* Classes Grid */}
          {filteredModules.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center space-y-3">
              <BookOpen className="h-9 w-9 mx-auto text-primary/70" />
              <div className="text-sm font-bold text-foreground">
                {modules.length === 0
                  ? "No classes created or assigned yet"
                  : "No classes matched your search filter"}
              </div>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                {modules.length === 0
                  ? "Click Create Class to set up your subject class for attendance tracking, marks entry, and student enrollment."
                  : "Try clearing your search filter or switching class level."}
              </p>
              {modules.length === 0 && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                >
                  <Plus className="h-4 w-4" /> Create Your First Class
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {filteredModules.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-border bg-card p-5 shadow-xs flex flex-col justify-between space-y-4 hover:border-primary/40 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-primary/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-primary">
                        {m.code}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-full bg-secondary/10 px-2.5 py-0.5 text-[11px] font-bold text-secondary">
                          {m.level || "Senior 1"}
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditModal(m)}
                          className="rounded p-1 text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                          title="Edit Class"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteClass(m)}
                          className="rounded p-1 text-muted-foreground hover:text-red-600 hover:bg-red-500/10 transition-colors cursor-pointer"
                          title="Delete Class"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-primary shrink-0" /> {m.name}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {m.department} &bull; {m.semester}
                    </p>
                    <p className="text-[11px] font-semibold text-primary">
                      Assigned Teacher: {m.teacherName || "Unassigned"}
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2 border-y border-border/60 py-3 text-center text-xs">
                    <div>
                      <span className="text-[10px] text-muted-foreground block">Students</span>
                      <span className="font-bold text-foreground inline-flex items-center gap-1">
                        <Users className="h-3 w-3 text-primary" /> {m.enrolled || 0}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-muted-foreground block">Attendance</span>
                      <span className="font-bold text-foreground inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-secondary" />{" "}
                        {m.enrolled > 0 ? `${m.avgAttendance}%` : "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-muted-foreground block">Avg Marks</span>
                      <span className="font-bold text-foreground inline-flex items-center gap-1">
                        <Award className="h-3 w-3 text-amber-500" />{" "}
                        {m.enrolled > 0 ? `${m.avgGrade}%` : "—"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs gap-2">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        m.atRisk > 0 ? "text-[color:var(--risk-high)]" : "text-emerald-600"
                      }`}
                    >
                      <ShieldAlert className="h-3.5 w-3.5" /> {m.atRisk || 0} high-risk
                    </span>
                    <div className="flex items-center gap-2.5">
                      <Link
                        to={`/teacher/my-classes/${m.id}`}
                        className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary font-semibold"
                        title="View Class Details"
                      >
                        <Eye className="h-3.5 w-3.5" /> View
                      </Link>
                      <Link
                        to={`/teacher/attendance?moduleId=${encodeURIComponent(m.id)}`}
                        className="text-primary font-semibold hover:underline"
                      >
                        Attendance
                      </Link>
                      <Link
                        to={`/teacher/enter-marks?moduleId=${encodeURIComponent(m.id)}`}
                        className="text-secondary font-semibold hover:underline"
                      >
                        Marks
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Create / Edit Class Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-primary text-primary-foreground px-6 py-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold">
                  {editingModuleId ? "Edit Class / Subject" : "Create New Class / Subject"}
                </h2>
                <p className="text-[11px] opacity-90">
                  Assigned to {user?.name || "your teaching account"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1 hover:bg-white/15 cursor-pointer"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveClass} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Subject / Class Code *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. PHY-101"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Class Level *
                  </label>
                  <select
                    value={formData.level}
                    onChange={(e) => setFormData({ ...formData, level: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    {CLASS_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">
                  Class / Subject Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Physics — Senior 1A"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Department / Stream
                  </label>
                  <select
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    {departmentOptions.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Term / Semester
                  </label>
                  <input
                    type="text"
                    value={formData.semester}
                    onChange={(e) => setFormData({ ...formData, semester: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Max CAT Marks
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="100"
                    value={formData.maxCat}
                    onChange={(e) => setFormData({ ...formData, maxCat: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Max Exam Marks
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="100"
                    value={formData.maxExam}
                    onChange={(e) => setFormData({ ...formData, maxExam: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-lg border border-border px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-accent cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-5 py-2 text-xs font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 cursor-pointer"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editingModuleId ? "Save Changes" : "Create Class"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
