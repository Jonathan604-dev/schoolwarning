import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Plus, Search, Trash2, UserPlus, X, Edit, Eye, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/stores/authStore";
import { teacherAPI, departmentAPI } from "@/lib/api";

export default function Teachers() {
  const minPassword = useAuthStore((st) => st.user?.minPasswordLength) || 8;
  const [teachers, setTeachers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    department: "Computer Science",
    password: "",
  });

  const [editFormData, setEditFormData] = useState({
    id: "",
    name: "",
    email: "",
    phone: "",
    department: "",
  });

  // Fetch teaching staff from live Neon PG
  const fetchTeachers = async () => {
    try {
      const res = await teacherAPI.getAll();
      if (res.success && res.teachers) {
        setTeachers(res.teachers);
      }
    } catch {
      toast.error("Failed to load teaching staff from school records.");
    } finally {
      setLoading(false);
    }
  };

  // Fetch campus departments dynamically for modal select options
  const fetchDepartments = async () => {
    try {
      const res = await departmentAPI.getAll();
      if (res.success && res.departments) {
        setDepartments(res.departments);
        if (res.departments.length > 0) {
          const defaultDept = res.departments[0].name;
          setFormData((prev) => ({ ...prev, department: defaultDept }));
          setEditFormData((prev) => ({ ...prev, department: defaultDept }));
        }
      }
    } catch (err) {
      console.error("Error loading departments:", err);
    }
  };

  // Setup WebSocket live sync listeners
  useEffect(() => {
    fetchTeachers();
    fetchDepartments();

    const handleSocketChange = (e) => {
      const payload = e.detail;
      if (payload && (payload.type === "teacher_change" || payload.type === "module_change")) {
        fetchTeachers();
      }
    };

    window.addEventListener("GSN_db_change", handleSocketChange);
    return () => {
      window.removeEventListener("GSN_db_change", handleSocketChange);
    };
  }, []);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleEditInputChange = (e) => {
    const { name, value } = e.target;
    setEditFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.phone || !formData.password) {
      toast.error("Please fill in all required fields.");
      return;
    }

    if (formData.password.length < minPassword) {
      toast.error(`First login password must be at least ${minPassword} characters.`);
      return;
    }

    setSaving(true);
    try {
      const res = await teacherAPI.create({
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        department: formData.department,
        password: formData.password,
      });

      if (res.success) {
        toast.success(`Teacher profile and credentials created for ${formData.name}!`);
        setIsModalOpen(false);
        fetchTeachers();
      } else {
        toast.error(res.message || "Failed to register teacher.");
      }
    } catch (err) {
      toast.error("An error occurred while communicating with database.");
    } finally {
      setSaving(false);
    }
  };

  const handleEditClick = (teacher) => {
    setEditFormData({
      id: teacher.id,
      name: teacher.name,
      email: teacher.email,
      phone: teacher.phone,
      department: teacher.department || (departments.length > 0 ? departments[0].name : "Computer Science"),
    });
    setIsEditModalOpen(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editFormData.name || !editFormData.email || !editFormData.phone) {
      toast.error("Please fill in all required fields.");
      return;
    }

    setSaving(true);
    try {
      const res = await teacherAPI.update(editFormData.id, {
        name: editFormData.name,
        email: editFormData.email,
        phone: editFormData.phone,
        department: editFormData.department,
      });

      if (res.success) {
        toast.success(`Teacher profile updated for ${editFormData.name}!`);
        setIsEditModalOpen(false);
        fetchTeachers();
      } else {
        toast.error(res.message || "Failed to update teacher profile.");
      }
    } catch (err) {
      toast.error("An error occurred while communicating with database.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id, name) => {
    const classes = teachers.find((t) => t.id === id)?.assignedModules || [];
    const effect = classes.length ? ` These classes will have no teacher: ${classes.map((c) => c.code).join(", ")}.` : "";
    if (!window.confirm(`Remove teacher "${name}"?${effect}`)) return;
    const toastId = toast.loading("Removing teacher from campus roster...");
    try {
      const res = await teacherAPI.delete(id);
      if (res.success) {
        toast.success(`Teacher "${name}" removed from campus roster.`, { id: toastId });
        fetchTeachers();
      } else {
        toast.error(res.message || "Failed to remove teacher.", { id: toastId });
      }
    } catch (err) {
      toast.error("An error occurred while removing teacher.", { id: toastId });
    }
  };

  const filteredTeachers = teachers.filter((t) =>
    t.name.toLowerCase().includes(search.toLowerCase()) ||
    t.email.toLowerCase().includes(search.toLowerCase()) ||
    t.department.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Manage Teaching Staff</h1>
          <p className="text-sm text-muted-foreground">Register faculty members, adjust department assignments, and review active module allocations.</p>
        </div>
        <button
          onClick={() => {
            setFormData({
              name: "",
              email: "",
              phone: "",
              department: departments.length > 0 ? departments[0].name : "Computer Science",
              password: "",
            });
            setIsModalOpen(true);
          }}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-transform active:scale-95 cursor-pointer shadow-sm"
        >
          <Plus className="h-4 w-4" /> Add Faculty Member
        </button>
      </div>

      {/* Search Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-card p-4 rounded-xl border border-border">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search teachers by name, email, or department..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-4 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
          />
        </div>
      </div>

      {/* Teachers Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border text-sm">
            <thead className="bg-muted/30">
              <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                <th className="px-5 py-3.5 font-semibold">Teacher Name</th>
                <th className="px-5 py-3.5 font-semibold">Email</th>
                <th className="px-5 py-3.5 font-semibold">Department</th>
                <th className="px-5 py-3.5 font-semibold">Phone</th>
                <th className="px-5 py-3.5 font-semibold text-center">Modules</th>
                <th className="px-5 py-3.5 font-semibold text-center">Status</th>
                <th className="px-5 py-3.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {loading ? (
                <tr>
                  <td colSpan="7" className="px-5 py-12 text-center text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-3">
                      <Loader2 className="h-8 w-8 text-primary animate-spin" />
                      <p className="text-xs">Syncing faculty registry...</p>
                    </div>
                  </td>
                </tr>
              ) : filteredTeachers.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-5 py-10 text-center text-muted-foreground">
                    No faculty members found matching search parameters.
                  </td>
                </tr>
              ) : (
                filteredTeachers.map((t) => (
                  <tr key={t.id} className="hover:bg-accent/20 transition-colors">
                    <td className="px-5 py-3.5 font-medium text-foreground">{t.name}</td>
                    <td className="px-5 py-3.5 text-muted-foreground">
                      <div className="flex items-center gap-1.5">
                        <span>{t.email}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-foreground">{t.department}</td>
                    <td className="px-5 py-3.5 text-muted-foreground">{t.phone}</td>
                    <td className="px-5 py-3.5 text-center text-foreground font-semibold">
                      {Array.isArray(t.assignedModules) && t.assignedModules.length > 0 ? (
                        <div className="flex flex-wrap justify-center gap-1">
                          {t.assignedModules.map((am) => (
                            <span key={am.id} className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                              {am.level}: {am.name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span>{t.modulesCount || 0}</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-center">
                      <span className="inline-flex items-center rounded-full bg-[color:var(--risk-low)]/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[color:var(--risk-low)]">
                        {t.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          to={`/admin/teachers/${t.id}`}
                          className="p-1.5 rounded-md border border-border text-muted-foreground hover:text-primary hover:border-primary transition-colors cursor-pointer"
                          title="View Teacher Performance & Insights"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          onClick={() => handleEditClick(t)}
                          className="p-1.5 rounded-md border border-border text-muted-foreground hover:text-secondary hover:border-secondary transition-colors cursor-pointer"
                          title="Edit Profile"
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(t.id, t.name)}
                          className="p-1.5 rounded-md border border-border text-muted-foreground hover:text-[color:var(--risk-high)] hover:border-[color:var(--risk-high)] transition-colors cursor-pointer"
                          title="Remove Teacher"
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

      {/* ========================================================================= */}
      {/* 🚀 MODAL: REGISTER TEACHER */}
      {/* ========================================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" onClick={() => !saving && setIsModalOpen(false)} />
          <div className="relative w-full max-w-md transform rounded-2xl border border-border bg-card p-6 shadow-2xl transition-all animate-in fade-in zoom-in-95 duration-200">
            {!saving && (
              <button
                onClick={() => setIsModalOpen(false)}
                className="absolute right-4 top-4 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent p-1 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            <div className="mb-4 flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" />
              <div>
                <h3 className="text-lg font-bold text-foreground">Register Campus Faculty</h3>
                <p className="text-xs text-muted-foreground">Add a teaching staff profile for G.S NYAGATARE registers.</p>
              </div>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Full Name *</label>
                <input
                  type="text"
                  name="name"
                  required
                  disabled={saving}
                  placeholder="e.g. Emmanuel Kwizera"
                  value={formData.name}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Academic Email *</label>
                <input
                  type="email"
                  name="email"
                  required
                  disabled={saving}
                  placeholder="e.g. emmanuel@gsnyagatare.rw"
                  value={formData.email}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Phone Number *</label>
                <input
                  type="text"
                  name="phone"
                  required
                  disabled={saving}
                  placeholder="e.g. +250 788 666 666"
                  value={formData.phone}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Academic Department *</label>
                <select
                  name="department"
                  disabled={saving}
                  value={formData.department}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none disabled:opacity-5"
                >
                  {departments.length === 0 ? (
                    <option value="Computer Science">Computer Science</option>
                  ) : (
                    departments.map((d) => (
                      <option key={d.id} value={d.name}>{d.name}</option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">First Login Password *</label>
                <input
                  type="password"
                  name="password"
                  required
                  disabled={saving}
                  placeholder="Minimum 6 characters"
                  value={formData.password}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none disabled:opacity-50"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-md border border-border bg-card px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer shadow-sm transition-transform active:scale-95 disabled:opacity-50 flex items-center gap-1.5"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving...
                    </>
                  ) : (
                    "Save Profile"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 🚀 MODAL: EDIT TEACHER */}
      {/* ========================================================================= */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" onClick={() => !saving && setIsEditModalOpen(false)} />
          <div className="relative w-full max-w-md transform rounded-2xl border border-border bg-card p-6 shadow-2xl transition-all animate-in fade-in zoom-in-95 duration-200">
            {!saving && (
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="absolute right-4 top-4 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent p-1 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            <div className="mb-4 flex items-center gap-2">
              <Edit className="h-5 w-5 text-secondary" />
              <div>
                <h3 className="text-lg font-bold text-foreground">Edit Faculty Profile</h3>
                <p className="text-xs text-muted-foreground">Modify active profile settings for G.S NYAGATARE teaching staff.</p>
              </div>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Full Name *</label>
                <input
                  type="text"
                  name="name"
                  required
                  disabled={saving}
                  placeholder="e.g. Emmanuel Kwizera"
                  value={editFormData.name}
                  onChange={handleEditInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Academic Email *</label>
                <input
                  type="email"
                  name="email"
                  required
                  disabled={saving}
                  placeholder="e.g. emmanuel@gsnyagatare.rw"
                  value={editFormData.email}
                  onChange={handleEditInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Phone Number *</label>
                <input
                  type="text"
                  name="phone"
                  required
                  disabled={saving}
                  placeholder="e.g. +250 788 666 666"
                  value={editFormData.phone}
                  onChange={handleEditInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Academic Department *</label>
                <select
                  name="department"
                  disabled={saving}
                  value={editFormData.department}
                  onChange={handleEditInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none disabled:opacity-5"
                >
                  {departments.length === 0 ? (
                    <option value="Computer Science">Computer Science</option>
                  ) : (
                    departments.map((d) => (
                      <option key={d.id} value={d.name}>{d.name}</option>
                    ))
                  )}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setIsEditModalOpen(false)}
                  className="rounded-md border border-border bg-card px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-secondary px-4 py-2 text-xs font-semibold text-secondary-foreground hover:bg-secondary/90 cursor-pointer shadow-sm transition-transform active:scale-95 disabled:opacity-50 flex items-center gap-1.5"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving...
                    </>
                  ) : (
                    "Update Profile"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
