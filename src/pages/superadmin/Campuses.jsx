import { useState, useEffect } from "react";
import { Building2, MapPin, Plus, Search, Users, Trash2, Edit, X, Phone, Mail, Globe, Check, AlertTriangle, Loader2 } from "lucide-react";
import { ROLES } from "@/constants/roles";
import { toast } from "sonner";
import { campusAPI, userAPI } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";

export default function Campuses() {
  const user = useAuthStore((state) => state.user);

  // Data States
  const [campuses, setCampuses] = useState([]);
  const [adminUsers, setAdminUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [q, setQ] = useState("");

  // Modal Control States
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [selectedCampus, setSelectedCampus] = useState(null);

  // Form Fields
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    location: "",
    phone: "",
    email: "",
    website: "",
    description: "",
    status: "active",
    adminId: "",
  });

  // Fetch campuses and admin users on mount
  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);

      // Fetch campuses
      const campusData = await campusAPI.getAll();
      if (campusData.success) {
        setCampuses(campusData.campuses || []);
      }

      // Fetch admin users (CAMPUS_ADMIN and SUPER_ADMIN roles)
      try {
        const usersData = await userAPI.getAll();
        if (usersData.success) {
          const admins = usersData.users?.filter(
            (u) => u.role === "CAMPUS_ADMIN" || u.role === "SUPER_ADMIN"
          ) || [];
          setAdminUsers(admins);
        }
      } catch (err) {
        console.warn("Could not fetch users from API, will use empty list", err);
        setAdminUsers([]);
      }
    } catch (err) {
      toast.error("Failed to load data: " + err.message);
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Find Admin Name Helper
  const getAdminName = (adminId) => {
    if (!adminId) return "Unassigned";
    const admin = adminUsers.find((u) => u.id === adminId);
    return admin ? admin.name : "Unassigned";
  };

  // Open Create Modal
  const openCreate = () => {
    setFormData({
      name: "",
      code: "",
      location: "",
      phone: "",
      email: "",
      website: "",
      description: "",
      status: "active",
      adminId: adminUsers[0]?.id || "",
    });
    setIsCreateOpen(true);
  };

  // Open Edit Modal
  const openEdit = (campus) => {
    setSelectedCampus(campus);
    setFormData({
      name: campus.name,
      code: campus.code,
      location: campus.location,
      phone: campus.phone,
      email: campus.email,
      website: campus.website,
      description: campus.description || "",
      status: campus.status,
      adminId: campus.adminId || "",
    });
    setIsEditOpen(true);
  };

  // Open Delete Modal
  const openDelete = (campus) => {
    setSelectedCampus(campus);
    setIsDeleteOpen(true);
  };

  // Handle Form Inputs
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // Submit: Create Campus
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.location || !formData.phone || !formData.email) {
      toast.error("Please fill in all required fields.");
      return;
    }

    try {
      setSubmitting(true);
      const response = await campusAPI.create({
        name: formData.name,
        code: formData.code,
        location: formData.location,
        phone: formData.phone,
        email: formData.email,
        website: formData.website,
        description: formData.description,
        status: formData.status,
        adminId: formData.adminId || null,
      });

      if (response.success) {
        toast.success(`Campus "${formData.name}" successfully created!`);
        setIsCreateOpen(false);
        await fetchData();
      }
    } catch (err) {
      toast.error("Failed to create campus: " + err.message);
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  // Submit: Edit Campus
  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.location || !formData.phone || !formData.email) {
      toast.error("Please fill in all required fields.");
      return;
    }

    try {
      setSubmitting(true);
      const response = await campusAPI.update(selectedCampus.id, {
        name: formData.name,
        code: formData.code,
        location: formData.location,
        phone: formData.phone,
        email: formData.email,
        website: formData.website,
        description: formData.description,
        status: formData.status,
        adminId: formData.adminId || null,
      });

      if (response.success) {
        toast.success(`Campus "${formData.name}" configuration updated!`);
        setIsEditOpen(false);
        await fetchData();
      }
    } catch (err) {
      toast.error("Failed to update campus: " + err.message);
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  // Submit: Delete Campus
  const handleDeleteSubmit = async () => {
    try {
      setSubmitting(true);
      const response = await campusAPI.delete(selectedCampus.id);

      if (response.success) {
        toast.success(`Campus "${selectedCampus.name}" removed successfully.`);
        setIsDeleteOpen(false);
        await fetchData();
      }
    } catch (err) {
      toast.error("Failed to delete campus: " + err.message);
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  // Filter Logic
  const filteredCampuses = campuses.filter(
    (c) =>
      c.name.toLowerCase().includes(q.toLowerCase()) ||
      c.location.toLowerCase().includes(q.toLowerCase()) ||
      (c.code && c.code.toLowerCase().includes(q.toLowerCase()))
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto mb-2" />
          <p className="text-muted-foreground">Loading campuses...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Manage Campuses</h1>
          <p className="text-sm text-muted-foreground">All active G.S NYAGATARE Early Warning System campuses, locations, and assigned leaders.</p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-transform active:scale-95 cursor-pointer shadow-sm"
        >
          <Plus className="h-4 w-4" /> Add New Campus
        </button>
      </div>

      {/* Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-card p-4 rounded-xl border border-border">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search campuses by name, location, or code..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-4 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
          />
        </div>
      </div>

      {/* Grid of Campus Cards */}
      {filteredCampuses.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center text-muted-foreground">
          {campuses.length === 0 ? "No campuses found. Create your first campus." : "No campuses found matching search parameter query."}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filteredCampuses.map((c) => (
            <div
              key={c.id}
              className="group relative flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
            >
              {/* Card Upper Segment */}
              <div>
                <div className="flex items-start justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Building2 className="h-5.5 w-5.5" />
                  </div>
                  <div className="flex items-center gap-1">
                    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${c.status === "active"
                        ? "bg-[color:var(--risk-low)]/15 text-[color:var(--risk-low)]"
                        : "bg-[color:var(--risk-high)]/15 text-[color:var(--risk-high)]"
                      }`}>
                      {c.status}
                    </span>
                  </div>
                </div>

                <div className="mt-4">
                  {c.code && (
                    <span className="text-[10px] font-bold font-mono text-primary uppercase tracking-wider">{c.code}</span>
                  )}
                  <h3 className="text-base font-bold text-foreground mt-0.5 leading-snug">{c.name}</h3>
                  <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span>{c.location}</span>
                  </div>
                </div>

                {/* Sub Contact Details */}
                <div className="mt-4 space-y-1.5 border-t border-border/60 pt-3 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-muted-foreground/75" />
                    <span>{c.phone}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 text-muted-foreground/75" />
                    <span>{c.email}</span>
                  </div>
                  {c.website && (
                    <div className="flex items-center gap-2">
                      <Globe className="h-3.5 w-3.5 text-muted-foreground/75" />
                      <a href={c.website} target="_blank" rel="noreferrer" className="hover:text-primary hover:underline">
                        Visit website
                      </a>
                    </div>
                  )}
                </div>
              </div>

              {/* Card Footer Segment with actions and admin details */}
              <div className="mt-5 border-t border-border/60 pt-3 space-y-3.5">
                <div className="flex items-center justify-between text-xs text-muted-foreground bg-accent/20 p-2 rounded-lg border border-border/40">
                  <div className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-primary" />
                    <span>Admin:</span>
                  </div>
                  <span className="font-bold text-foreground">{getAdminName(c.adminId)}</span>
                </div>

                <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                  <span>Est: {c.established || "—"}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openEdit(c)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded border border-border bg-card text-muted-foreground hover:text-primary hover:border-primary transition-colors cursor-pointer"
                      title="Edit Campus config"
                    >
                      <Edit className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => openDelete(c)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded border border-border bg-card text-muted-foreground hover:text-[color:var(--risk-high)] hover:border-[color:var(--risk-high)] transition-colors cursor-pointer"
                      title="Delete Campus assets"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 🚀 MODAL: CREATE CAMPUS */}
      {/* ========================================================================= */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setIsCreateOpen(false)} />
          <div className="relative w-full max-w-md transform rounded-2xl border border-border bg-card p-6 shadow-2xl transition-all animate-in fade-in zoom-in-95 duration-200">
            <button
              onClick={() => setIsCreateOpen(false)}
              className="absolute right-4 top-4 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent p-1 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-4 flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              <div>
                <h3 className="text-lg font-bold text-foreground">Add New Campus</h3>
                <p className="text-xs text-muted-foreground">Register an official G.S NYAGATARE Early Warning System physical campus.</p>
              </div>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">School / Section Name *</label>
                  <input
                    type="text"
                    name="name"
                    required
                    placeholder="e.g. G.S NYAGATARE Main School"
                    value={formData.name}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Campus Code (Optional)</label>
                  <input
                    type="text"
                    name="code"
                    placeholder="e.g. UK-MSZ"
                    value={formData.code}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Physical Location *</label>
                <input
                  type="text"
                  name="location"
                  required
                  placeholder="e.g. Musanze, Northern Province"
                  value={formData.location}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Telephone Contact *</label>
                  <input
                    type="text"
                    name="phone"
                    required
                    placeholder="e.g. +250 788 200 200"
                    value={formData.phone}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Academic Email *</label>
                  <input
                    type="email"
                    name="email"
                    required
                    placeholder="e.g. musanze@gsnyagatare.rw"
                    value={formData.email}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Campus Web Portal Link</label>
                <input
                  type="url"
                  name="website"
                  placeholder="e.g. https://gsnyagatare.rw"
                  value={formData.website}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Brief Description</label>
                <textarea
                  name="description"
                  rows={2}
                  placeholder="Enter short description of the campus..."
                  value={formData.description}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Assigned Admin</label>
                  <select
                    name="adminId"
                    value={formData.adminId}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="">Unassigned</option>
                    {adminUsers.map((adm) => (
                      <option key={adm.id} value={adm.id}>{adm.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Campus Status</label>
                  <select
                    name="status"
                    value={formData.status}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="rounded-md border border-border bg-card px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer shadow-sm transition-transform active:scale-95"
                >
                  Save Campus Config
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 🚀 MODAL: EDIT CAMPUS */}
      {/* ========================================================================= */}
      {isEditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setIsEditOpen(false)} />
          <div className="relative w-full max-w-md transform rounded-2xl border border-border bg-card p-6 shadow-2xl transition-all animate-in fade-in zoom-in-95 duration-200">
            <button
              onClick={() => setIsEditOpen(false)}
              className="absolute right-4 top-4 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent p-1 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-4 flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              <div>
                <h3 className="text-lg font-bold text-foreground">Edit Campus Config</h3>
                <p className="text-xs text-muted-foreground">Adjust attributes for {selectedCampus?.name}.</p>
              </div>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">School / Section Name *</label>
                  <input
                    type="text"
                    name="name"
                    required
                    placeholder="e.g. G.S NYAGATARE Main School"
                    value={formData.name}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Campus Code (Optional)</label>
                  <input
                    type="text"
                    name="code"
                    placeholder="e.g. UK-MSZ"
                    value={formData.code}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Physical Location *</label>
                <input
                  type="text"
                  name="location"
                  required
                  placeholder="e.g. Musanze, Northern Province"
                  value={formData.location}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Telephone Contact *</label>
                  <input
                    type="text"
                    name="phone"
                    required
                    placeholder="e.g. +250 788 200 200"
                    value={formData.phone}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Academic Email *</label>
                  <input
                    type="email"
                    name="email"
                    required
                    placeholder="e.g. musanze@gsnyagatare.rw"
                    value={formData.email}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Campus Web Portal Link</label>
                <input
                  type="url"
                  name="website"
                  placeholder="e.g. https://gsnyagatare.rw"
                  value={formData.website}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Brief Description</label>
                <textarea
                  name="description"
                  rows={2}
                  placeholder="Enter short description of the campus..."
                  value={formData.description}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Assigned Admin</label>
                  <select
                    name="adminId"
                    value={formData.adminId}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="">Unassigned</option>
                    {adminUsers.map((adm) => (
                      <option key={adm.id} value={adm.id}>{adm.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Campus Status</label>
                  <select
                    name="status"
                    value={formData.status}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditOpen(false)}
                  className="rounded-md border border-border bg-card px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer shadow-sm transition-transform active:scale-95"
                >
                  Save Changes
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
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setIsDeleteOpen(false)} />
          <div className="relative w-full max-w-sm transform rounded-2xl border border-border bg-card p-6 shadow-2xl transition-all animate-in fade-in zoom-in-95 duration-200">
            <div className="flex flex-col items-center text-center space-y-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[color:var(--risk-high)]/10 text-[color:var(--risk-high)]">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground">Remove Campus Record</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Are you absolutely sure you want to delete the campus: **{selectedCampus?.name}**? This will unassign all related teachers and students records.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-center gap-2 pt-4">
              <button
                type="button"
                onClick={() => setIsDeleteOpen(false)}
                className="rounded-md border border-border bg-card px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteSubmit}
                className="rounded-md bg-[color:var(--risk-high)] px-4 py-2 text-xs font-semibold text-white hover:bg-[color:var(--risk-high)]/90 cursor-pointer shadow-sm transition-transform active:scale-95"
              >
                Delete Campus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}