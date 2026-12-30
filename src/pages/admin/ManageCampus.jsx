import { useState, useEffect } from "react";
import { Building2, Phone, MapPin, FolderOpen, User, PlusCircle, Edit2, Trash2, X, GraduationCap, Loader2, Sliders, Save } from "lucide-react";
import { toast } from "sonner";
import { departmentAPI, settingsAPI } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";
import TermsCard from "@/components/shared/TermsCard";

export default function ManageCampus() {
  const { user } = useAuthStore();

  const [campusDetails, setCampusDetails] = useState({
    name: "G.S NYAGATARE Main School",
    code: "GSN-NYA",
    phone: user?.phone || "+250 788 100 100",
    address: localStorage.getItem(`GSN_campus_address_${user?.campus || "Nyagatare"}`) || "Nyagatare Sector, Nyagatare District",
  });

  const [thresholds, setThresholds] = useState({
    attendanceLimit: 80,
    gpaWarningLimit: 60,
    repeatedAbsenceDays: 3,
    autoWarningSms: true,
  });
  const [savingThresholds, setSavingThresholds] = useState(false);

  // Dynamic PostgreSQL department list
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");

  // Modals state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [selectedDept, setSelectedDept] = useState(null);

  // Form states
  const [formData, setFormData] = useState({ name: "", code: "", head: "" });

  // Retrieve live departments from Neon Postgres
  const fetchDepartments = async () => {
    try {
      const res = await departmentAPI.getAll();
      if (res.success && res.departments) {
        setDepartments(res.departments);
      }
    } catch (err) {
      console.error("Error loading departments:", err);
      toast.error("Failed to load departments from system records.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDepartments();
    settingsAPI.get().then((res) => {
      if (res?.success && res.settings) {
        setThresholds({
          attendanceLimit: Number(res.settings.attendanceLimit || 80),
          gpaWarningLimit: Number(res.settings.gpaWarningLimit || 60),
          repeatedAbsenceDays: Number(res.settings.repeatedAbsenceDays || 3),
          autoWarningSms: res.settings.autoWarningSms !== false,
        });
      }
    }).catch(() => {});

    const handleSocketChange = (e) => {
      const payload = e.detail;
      if (payload && payload.type === "department_change") {
        fetchDepartments();
      }
    };

    window.addEventListener("GSN_db_change", handleSocketChange);
    return () => {
      window.removeEventListener("GSN_db_change", handleSocketChange);
    };
  }, []);

  const handleSaveThresholds = async (e) => {
    e.preventDefault();
    setSavingThresholds(true);
    try {
      const res = await settingsAPI.updateThresholds(thresholds);
      if (res?.success) {
        toast.success("School-approved attendance and academic warning thresholds updated!");
      }
    } catch (err) {
      toast.error("Failed to save thresholds: " + err.message);
    } finally {
      setSavingThresholds(false);
    }
  };

  const handleDetailsChange = (e) => {
    const { name, value } = e.target;
    setCampusDetails((prev) => ({ ...prev, [name]: value }));
  };

  const handleDetailsSubmit = (e) => {
    e.preventDefault();
    localStorage.setItem(`GSN_campus_address_${user?.campus || 'Nyagatare'}`, campusDetails.address);
    toast.success("Campus settings updated successfully!");
  };

  // CRUD actions
  const openAdd = () => {
    setFormData({ name: "", code: "", head: "" });
    setIsAddOpen(true);
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.head || !formData.code) {
      toast.error("Department name, code, and head of department are required.");
      return;
    }

    setSaving(true);
    try {
      const res = await departmentAPI.create({
        name: formData.name,
        code: formData.code,
        head: formData.head,
      });

      if (res.success) {
        toast.success(`Department "${formData.name}" added successfully!`);
        setIsAddOpen(false);
        fetchDepartments();
      } else {
        toast.error(res.message || "Failed to create department.");
      }
    } catch (err) {
      toast.error(err.message || "An error occurred while communicating with database.");
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (dept) => {
    setSelectedDept(dept);
    setFormData({ name: dept.name, code: dept.code, head: dept.head });
    setIsEditOpen(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.head || !formData.code) {
      toast.error("Department name, code, and head are required.");
      return;
    }

    setSaving(true);
    try {
      const res = await departmentAPI.update(selectedDept.id, {
        name: formData.name,
        code: formData.code,
        head: formData.head,
      });

      if (res.success) {
        toast.success(`Department "${formData.name}" updated successfully!`);
        setIsEditOpen(false);
        fetchDepartments();
      } else {
        toast.error(res.message || "Failed to update department.");
      }
    } catch (err) {
      toast.error(err.message || "An error occurred while updating the department.");
    } finally {
      setSaving(false);
    }
  };

  const openDelete = (dept) => {
    setSelectedDept(dept);
    setIsDeleteOpen(true);
  };

  const handleDeleteSubmit = async () => {
    setSaving(true);
    try {
      const res = await departmentAPI.delete(selectedDept.id);
      if (res.success) {
        toast.success(`Department "${selectedDept.name}" removed successfully!`);
        setIsDeleteOpen(false);
        fetchDepartments();
      } else {
        toast.error(res.message || "Failed to remove department.");
      }
    } catch (err) {
      toast.error(err.message || "An error occurred while deleting the department.");
    } finally {
      setSaving(false);
    }
  };

  const filteredDepts = departments.filter((d) =>
    d.name.toLowerCase().includes(search.toLowerCase()) ||
    d.code.toLowerCase().includes(search.toLowerCase()) ||
    d.head.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col gap-1.5 bg-[color:var(--uk-blue)]/5 border border-[color:var(--uk-blue)]/10 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <Building2 className="h-6 w-6 text-primary animate-pulse" />
          <h1 className="text-2xl font-bold text-foreground">School Profile & Early-Warning Thresholds</h1>
        </div>
        <p className="text-xs text-muted-foreground">
          School Administrator (Head Teacher) configuration for G.S NYAGATARE departments, school contact info, and school-approved attendance & academic warning thresholds.
        </p>
      </div>

      <TermsCard />

      {/* School-Approved Early Warning Thresholds */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <Sliders className="h-5 w-5 text-primary" />
          <h2 className="text-sm font-bold text-foreground">School-Approved Attendance & Academic Warning Thresholds</h2>
        </div>
        <form onSubmit={handleSaveThresholds} className="grid gap-4 sm:grid-cols-4 items-end">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">Min Attendance Rate (%)</label>
            <input
              type="number"
              min={50}
              max={95}
              value={thresholds.attendanceLimit}
              onChange={(e) => setThresholds({ ...thresholds, attendanceLimit: Number(e.target.value) })}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">Min Academic Pass Mark (%)</label>
            <input
              type="number"
              min={30}
              max={85}
              value={thresholds.gpaWarningLimit}
              onChange={(e) => setThresholds({ ...thresholds, gpaWarningLimit: Number(e.target.value) })}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">Repeated Absence Flag (Days)</label>
            <input
              type="number"
              min={1}
              max={15}
              value={thresholds.repeatedAbsenceDays}
              onChange={(e) => setThresholds({ ...thresholds, repeatedAbsenceDays: Number(e.target.value) })}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>
          <button
            type="submit"
            disabled={savingThresholds}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {savingThresholds ? "Saving..." : "Save Thresholds"}
          </button>
        </form>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left Side: Physical Settings Editor */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Building2 className="h-5 w-5 text-primary" />
            <h3 className="text-sm font-bold text-foreground font-sans">Campus Info Settings</h3>
          </div>

          <form onSubmit={handleDetailsSubmit} className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">Campus Title (Locked)</label>
              <input
                type="text"
                disabled
                value={campusDetails.name}
                className="w-full rounded-md border border-border bg-muted px-3 py-2 text-xs text-muted-foreground cursor-not-allowed outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">Campus Code (Locked)</label>
              <input
                type="text"
                disabled
                value={campusDetails.code}
                className="w-full rounded-md border border-border bg-muted px-3 py-2 text-xs text-muted-foreground font-mono cursor-not-allowed outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">Contact Phone Number</label>
              <div className="relative">
                <Phone className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  name="phone"
                  required
                  value={campusDetails.phone}
                  onChange={handleDetailsChange}
                  className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">Physical Site Address</label>
              <div className="relative">
                <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  name="address"
                  required
                  value={campusDetails.address}
                  onChange={handleDetailsChange}
                  className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex w-full h-9 items-center justify-center gap-1.5 rounded-md bg-primary text-xs font-semibold text-primary-foreground hover:bg-primary/95 transition-transform active:scale-95 cursor-pointer shadow-sm"
            >
              Save Campus Settings
            </button>
          </form>
        </div>

        {/* Right Side: Campus Departments Deck */}
        <div className="lg:col-span-2 rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <FolderOpen className="h-5 w-5 text-primary" />
              <h3 className="text-sm font-bold text-foreground font-sans">Campus Departments ({departments.length})</h3>
            </div>

            <button
              onClick={openAdd}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded bg-primary px-3 text-xs font-bold text-primary-foreground hover:bg-primary/95 transition-transform active:scale-95 shadow-sm cursor-pointer"
            >
              <PlusCircle className="h-4 w-4" /> Add Department
            </button>
          </div>

          {/* Quick Search */}
          <input
            type="text"
            placeholder="Search departments by name, code, or head..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
          />

          {/* Departments Grid */}
          <div className="grid gap-4 sm:grid-cols-2">
            {loading ? (
              <div className="sm:col-span-2 p-12 flex flex-col items-center justify-center gap-3 bg-accent/5 border border-dashed border-border rounded-xl">
                <Loader2 className="h-8 w-8 text-primary animate-spin" />
                <p className="text-xs text-muted-foreground">Loading departments...</p>
              </div>
            ) : filteredDepts.length === 0 ? (
              <div className="sm:col-span-2 p-8 text-center text-xs text-muted-foreground">
                No local campus departments found matching your search.
              </div>
            ) : (
              filteredDepts.map((d) => (
                <div
                  key={d.id}
                  className="rounded-lg border border-border/80 bg-accent/10 p-4 flex flex-col justify-between hover:border-primary/30 transition-colors shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between">
                      <span className="text-[10px] font-mono font-bold text-primary bg-primary/10 rounded px-2 py-0.5 uppercase">
                        {d.code}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEdit(d)}
                          className="p-1 rounded text-muted-foreground hover:text-primary hover:bg-card transition-colors cursor-pointer"
                          title="Edit"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => openDelete(d)}
                          className="p-1 rounded text-muted-foreground hover:text-[color:var(--risk-high)] hover:bg-card transition-colors cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <h4 className="text-sm font-bold text-foreground mt-3 leading-snug">{d.name}</h4>
                  </div>

                  <div className="mt-4 border-t border-border/40 pt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <User className="h-3.5 w-3.5 text-primary/75" />
                    <span>Head: <strong className="text-foreground">{d.head}</strong></span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 🚀 MODAL: ADD DEPARTMENT */}
      {/* ========================================================================= */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" onClick={() => !saving && setIsAddOpen(false)} />
          <div className="relative w-full max-w-sm transform rounded-2xl border border-border bg-card p-6 shadow-2xl transition-all animate-in fade-in zoom-in-95 duration-200">
            {!saving && (
              <button
                onClick={() => setIsAddOpen(false)}
                className="absolute right-4 top-4 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent p-1 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            <div className="mb-4 flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-primary" />
              <h3 className="text-base font-bold text-foreground">Add New Department</h3>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Department Name *</label>
                <input
                  type="text"
                  required
                  disabled={saving}
                  value={formData.name}
                  onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none disabled:opacity-55"
                  placeholder="e.g. Computer Science"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Department Code *</label>
                <input
                  type="text"
                  required
                  disabled={saving}
                  value={formData.code}
                  onChange={(e) => setFormData((p) => ({ ...p, code: e.target.value }))}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none disabled:opacity-55 uppercase"
                  placeholder="e.g. CS"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Head of Department *</label>
                <input
                  type="text"
                  required
                  disabled={saving}
                  value={formData.head}
                  onChange={(e) => setFormData((p) => ({ ...p, head: e.target.value }))}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none disabled:opacity-55"
                  placeholder="e.g. Patrick Mugisha"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setIsAddOpen(false)}
                  className="rounded-md border border-border bg-card px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/95 disabled:opacity-50 cursor-pointer shadow-sm transition-transform active:scale-95 flex items-center gap-1.5"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Creating...
                    </>
                  ) : (
                    "Create Department"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 🚀 MODAL: EDIT DEPARTMENT */}
      {/* ========================================================================= */}
      {isEditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" onClick={() => !saving && setIsEditOpen(false)} />
          <div className="relative w-full max-w-sm transform rounded-2xl border border-border bg-card p-6 shadow-2xl transition-all animate-in fade-in zoom-in-95 duration-200">
            {!saving && (
              <button
                onClick={() => setIsEditOpen(false)}
                className="absolute right-4 top-4 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent p-1 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            <div className="mb-4 flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-primary" />
              <h3 className="text-base font-bold text-foreground">Edit Department</h3>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Department Name *</label>
                <input
                  type="text"
                  required
                  disabled={saving}
                  value={formData.name}
                  onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none disabled:opacity-55"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Department Code *</label>
                <input
                  type="text"
                  required
                  disabled={saving}
                  value={formData.code}
                  onChange={(e) => setFormData((p) => ({ ...p, code: e.target.value }))}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none disabled:opacity-55 uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Head of Department *</label>
                <input
                  type="text"
                  required
                  disabled={saving}
                  value={formData.head}
                  onChange={(e) => setFormData((p) => ({ ...p, head: e.target.value }))}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none disabled:opacity-55"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setIsEditOpen(false)}
                  className="rounded-md border border-border bg-card px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/95 disabled:opacity-50 cursor-pointer shadow-sm transition-transform active:scale-95 flex items-center gap-1.5"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving...
                    </>
                  ) : (
                    "Save Changes"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 🚀 MODAL: CONFIRM DELETE */}
      {/* ========================================================================= */}
      {isDeleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" onClick={() => !saving && setIsDeleteOpen(false)} />
          <div className="relative w-full max-w-sm transform rounded-2xl border border-border bg-card p-6 shadow-2xl transition-all animate-in fade-in zoom-in-95 duration-200">
            <h3 className="text-base font-bold text-foreground">Remove Department</h3>
            <p className="text-xs text-muted-foreground mt-2">
              Are you sure you want to remove the <strong className="text-foreground">"{selectedDept?.name}"</strong> department? This operation is permanent.
            </p>

            <div className="flex items-center justify-end gap-2 pt-4 mt-2 border-t border-border/60">
              <button
                type="button"
                disabled={saving}
                onClick={() => setIsDeleteOpen(false)}
                className="rounded-md border border-border bg-card px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer transition-colors disabled:opacity-50"
              >
                No, Keep
              </button>
              <button
                onClick={handleDeleteSubmit}
                disabled={saving}
                className="rounded-md bg-[color:var(--risk-high)] px-4 py-2 text-xs font-semibold text-white hover:bg-[color:var(--risk-high)]/90 disabled:opacity-50 cursor-pointer shadow-sm transition-transform active:scale-95 flex items-center gap-1.5"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Removing...
                  </>
                ) : (
                  "Yes, Remove"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
