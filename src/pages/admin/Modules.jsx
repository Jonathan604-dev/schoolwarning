import { useEffect, useState } from "react";
import { BookOpen, Plus, Search, Award, Users, Edit, Trash2, X, Loader2, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { moduleAPI, teacherAPI, departmentAPI } from "@/lib/api";
import { percent } from "@/lib/results";

const CLASS_LEVELS = [
  "Primary 1", "Primary 2", "Primary 3", "Primary 4", "Primary 5", "Primary 6",
  "Senior 1", "Senior 2", "Senior 3", "Senior 4", "Senior 5", "Senior 6",
];

export default function Modules() {
  const [modules, setModules] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("all");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMod, setEditingMod] = useState(null);

  const [formData, setFormData] = useState({
    code: "",
    name: "",
    department: "Mathematics & Sciences",
    level: "Senior 1",
    semester: "",
    teacherId: "",
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const [modRes, teachRes, deptRes] = await Promise.all([
        moduleAPI.getAll(),
        teacherAPI.getAll().catch(() => ({ success: false, teachers: [] })),
        departmentAPI.getAll().catch(() => ({ success: false, departments: [] })),
      ]);
      if (modRes?.success) setModules(modRes.modules || []);
      if (teachRes?.success) setTeachers(teachRes.teachers || []);
      if (deptRes?.success) setDepartments(deptRes.departments || []);
    } catch (err) {
      toast.error("Failed to load classes & subjects: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const onChange = () => loadData();
    window.addEventListener("GSN_db_change", onChange);
    return () => window.removeEventListener("GSN_db_change", onChange);
  }, []);

  const openCreate = () => {
    setEditingMod(null);
    setFormData({
      code: "",
      name: "",
      department: departments[0]?.name || "Mathematics & Sciences",
      level: "Senior 1",
      semester: "",
      teacherId: teachers[0]?.id || "",
    });
    setIsModalOpen(true);
  };

  const openEdit = (m) => {
    setEditingMod(m);
    setFormData({
      code: m.code || "",
      name: m.name || "",
      department: m.department || "Mathematics & Sciences",
      level: m.level || "Senior 1",
      semester: m.semester || "",
      teacherId: m.teacherId || m.createdBy || "",
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.code || !formData.name) {
      toast.error("Subject code and title are required.");
      return;
    }
    setSaving(true);
    try {
      const assigned = teachers.find((t) => t.id === formData.teacherId);
      const payload = {
        ...formData,
        teacherName: assigned?.name || "Unassigned",
      };
      const res = editingMod
        ? await moduleAPI.update(editingMod.id, payload)
        : await moduleAPI.create(payload);

      if (res?.success) {
        toast.success(editingMod ? "Class/Subject & teacher assignment updated!" : "Class/Subject created and teacher assigned!");
        setIsModalOpen(false);
        loadData();
      } else {
        toast.error(res?.message || "Failed to save class/subject.");
      }
    } catch (err) {
      toast.error("Save error: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (m) => {
    if (m.enrolled > 0 && !window.confirm(`${m.name} has ${m.enrolled} students. Delete it?`)) return;
    if (!m.enrolled && !window.confirm(`Delete ${m.name}? It cannot be brought back.`)) return;
    try {
      const res = await moduleAPI.delete(m.id);
      if (res?.success) {
        toast.success(`Removed ${m.name}.`);
        loadData();
      }
    } catch (err) {
      toast.error("Delete failed: " + err.message);
    }
  };

  const filteredModules = modules.filter((m) => {
    const matchesSearch =
      String(m.name || "").toLowerCase().includes(search.toLowerCase()) ||
      String(m.code || "").toLowerCase().includes(search.toLowerCase()) ||
      String(m.level || "").toLowerCase().includes(search.toLowerCase()) ||
      String(m.teacherName || "").toLowerCase().includes(search.toLowerCase());
    const matchesDept = deptFilter === "all" || m.department === deptFilter;
    return matchesSearch && matchesDept;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Classes & Subjects Management</h1>
          <p className="text-sm text-muted-foreground">
            Create classes and subjects, assign teachers, and monitor attendance and academic performance across classes.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer shadow-sm"
        >
          <Plus className="h-4 w-4" /> Create Class / Subject
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-card p-4 rounded-xl border border-border">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by subject, code, class level, or assigned teacher..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-4 text-xs text-foreground focus:border-primary focus:outline-none"
          />
        </div>

        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
        >
          <option value="all">All Sections / Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.name}>{d.name}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border text-sm">
            <thead className="bg-muted/30">
              <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 font-semibold">Subject & Code</th>
                <th className="px-4 py-3 font-semibold">Class Level</th>
                <th className="px-4 py-3 font-semibold">Assigned Teacher</th>
                <th className="px-4 py-3 font-semibold text-center">Learners</th>
                <th className="px-4 py-3 font-semibold text-center">Avg Attendance</th>
                <th className="px-4 py-3 font-semibold text-center">Avg Marks</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {loading ? (
                <tr>
                  <td colSpan="7" className="py-10 text-center text-xs text-muted-foreground">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-primary" /> Loading classes & subjects...
                  </td>
                </tr>
              ) : filteredModules.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-10 text-center text-xs text-muted-foreground">
                    No classes or subjects matched your filters.
                  </td>
                </tr>
              ) : (
                filteredModules.map((m) => (
                  <tr key={m.id} className="hover:bg-accent/20 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-primary shrink-0" />
                        <div>
                          <div className="font-semibold text-foreground">{m.name}</div>
                          <div className="text-[11px] font-mono text-muted-foreground">{m.code} • {m.department}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-foreground">{m.level || "Senior 1"}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary">
                        <UserCheck className="h-3 w-3" /> {m.teacherName || "Unassigned"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center text-xs font-bold text-foreground">
                      <span className="inline-flex items-center gap-1"><Users className="h-3 w-3 text-muted-foreground" /> {m.enrolled || 0}</span>
                    </td>
                    <td className="px-4 py-3 text-center text-xs font-bold">{percent(m.avgAttendance)}</td>
                    <td className="px-4 py-3 text-center text-xs font-bold">
                      <span className="inline-flex items-center gap-1"><Award className="h-3.5 w-3.5 text-amber-500" /> {percent(m.avgGrade)}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => openEdit(m)}
                          className="p-1.5 rounded-md border border-border text-muted-foreground hover:text-foreground cursor-pointer"
                          title="Edit / Reassign Teacher"
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(m)}
                          className="p-1.5 rounded-md border border-border text-muted-foreground hover:text-destructive cursor-pointer"
                          title="Delete Class/Subject"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">
                {editingMod ? "Edit Class / Subject & Teacher" : "Create Class / Subject"}
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="text-muted-foreground hover:text-foreground cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Subject Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. PHY-201"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Class Level *</label>
                  <select
                    value={formData.level}
                    onChange={(e) => setFormData({ ...formData, level: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                  >
                    {CLASS_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>{lvl}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Subject Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Physics"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Department / Section</label>
                <select
                  value={formData.department}
                  onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  {departments.length > 0 ? (
                    departments.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)
                  ) : (
                    <option value="Mathematics & Sciences">Mathematics & Sciences</option>
                  )}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Assign Teacher</label>
                <select
                  value={formData.teacherId}
                  onChange={(e) => setFormData({ ...formData, teacherId: e.target.value })}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  <option value="">-- Select Teacher --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.department})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-md border border-border px-4 py-2 text-xs font-semibold text-muted-foreground cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Assignment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
