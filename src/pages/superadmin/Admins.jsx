import { useState, useEffect } from "react";
import {
  Copy,
  Plus,
  Edit,
  Trash2,
  X,
  Search,
  Check,
  ShieldAlert,
  Key,
  Loader2,
  Power,
  UserCheck,
  UserX,
  Users,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { userAPI, departmentAPI } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";

const ROLE_OPTIONS = [
  { value: "CAMPUS_ADMIN", label: "School Administrator (Head Teacher)" },
  { value: "TEACHER", label: "Teacher" },
  { value: "SUPER_ADMIN", label: "System Administrator" },
];

const DEFAULT_ROLE_PERMS = {
  SUPER_ADMIN: [
    "MANAGE_USERS",
    "ASSIGN_ROLES",
    "ACTIVATE_DEACTIVATE_ACCOUNTS",
    "RESET_PASSWORDS",
    "MANAGE_SYSTEM_SETTINGS",
    "CONFIGURE_SMS_EMAIL",
    "VIEW_AUDIT_LOGS",
    "MANAGE_SECURITY_ACCESS",
    "MONITOR_SYSTEM_HEALTH",
  ],
  CAMPUS_ADMIN: [
    "REGISTER_STUDENTS",
    "LINK_PARENTS",
    "VIEW_EARLY_WARNINGS",
    "RECORD_INTERVENTIONS",
    "TRIGGER_PARENT_SMS",
    "VIEW_SCHOOL_REPORTS",
  ],
  TEACHER: [
    "RECORD_DAILY_ATTENDANCE",
    "ENTER_ACADEMIC_MARKS",
    "VIEW_CLASS_WARNINGS",
    "RECORD_INTERVENTIONS",
    "TRIGGER_PARENT_SMS",
  ],
};

const PERMISSION_LABELS = {
  MANAGE_USERS: "Manage Users",
  ASSIGN_ROLES: "Assign Roles",
  ACTIVATE_DEACTIVATE_ACCOUNTS: "Activate / Deactivate",
  RESET_PASSWORDS: "Reset Passwords",
  MANAGE_SYSTEM_SETTINGS: "System Settings",
  CONFIGURE_SMS_EMAIL: "SMS & Email Config",
  VIEW_AUDIT_LOGS: "Audit Logs",
  MANAGE_SECURITY_ACCESS: "Security & Access",
  MONITOR_SYSTEM_HEALTH: "System Health",
  REGISTER_STUDENTS: "Register Students",
  LINK_PARENTS: "Link Parents",
  VIEW_EARLY_WARNINGS: "View Warnings",
  RECORD_INTERVENTIONS: "Interventions",
  TRIGGER_PARENT_SMS: "Send Parent SMS",
  VIEW_SCHOOL_REPORTS: "School Reports",
  RECORD_DAILY_ATTENDANCE: "Daily Attendance",
  ENTER_ACADEMIC_MARKS: "Enter Marks",
  VIEW_CLASS_WARNINGS: "Class Warnings",
};

const ALL_ASSIGNABLE_PERMS = Object.keys(PERMISSION_LABELS);

const roleBadge = (role) => {
  if (role === "SUPER_ADMIN") return "bg-purple-500/10 text-purple-600 border-purple-500/20";
  if (role === "CAMPUS_ADMIN") return "bg-blue-500/10 text-blue-600 border-blue-500/20";
  return "bg-emerald-500/10 text-emerald-600 border-emerald-500/20";
};

const roleLabel = (role) => {
  if (role === "SUPER_ADMIN") return "System Admin";
  if (role === "CAMPUS_ADMIN") return "School Admin";
  if (role === "TEACHER") return "Teacher";
  return role;
};

export default function Admins() {
  const currentUser = useAuthStore((s) => s.user);
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("all");

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [resetPwNotice, setResetPwNotice] = useState("");

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "+250 788 ",
    role: "CAMPUS_ADMIN",
    campus: "Nyagatare",
    department: "Mathematics & Sciences",
    status: "active",
    password: "",
    permissions: DEFAULT_ROLE_PERMS.CAMPUS_ADMIN,
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      const [userRes, deptRes] = await Promise.all([
        userAPI.getAll("ALL"),
        departmentAPI.getAll().catch(() => ({ success: false, departments: [] })),
      ]);

      if (userRes?.success) {
        setUsers(
          (userRes.users || []).map((u) => ({
            ...u,
            status: u.status || "active",
            permissions: Array.isArray(u.permissions) && u.permissions.length > 0
              ? u.permissions
              : DEFAULT_ROLE_PERMS[u.role] || [],
          }))
        );
      }
      if (deptRes?.success) {
        setDepartments(deptRes.departments || []);
      }
    } catch (err) {
      toast.error("Failed to load user accounts: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCopy = (text, label) => {
    navigator.clipboard?.writeText(text);
    toast.success(`${label} copied to clipboard!`);
  };

  const generatePassword = () => {
    const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%";
    let pw = "GSN-";
    for (let i = 0; i < 8; i++) {
      pw += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setFormData((prev) => ({ ...prev, password: pw }));
    handleCopy(pw, "Generated temporary password");
  };

  const handleRoleChange = (nextRole) => {
    setFormData((prev) => ({
      ...prev,
      role: nextRole,
      permissions: [...(DEFAULT_ROLE_PERMS[nextRole] || [])],
    }));
  };

  const toggleFormPermission = (perm) => {
    setFormData((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(perm)
        ? prev.permissions.filter((p) => p !== perm)
        : [...prev.permissions, perm],
    }));
  };

  const openCreate = (presetRole = "CAMPUS_ADMIN") => {
    setFormData({
      name: "",
      email: "",
      phone: "+250 788 ",
      role: presetRole,
      campus: "Nyagatare",
      department: departments[0]?.name || "Mathematics & Sciences",
      status: "active",
      password: "",
      permissions: [...(DEFAULT_ROLE_PERMS[presetRole] || [])],
    });
    setIsCreateOpen(true);
  };

  const openEdit = (u) => {
    setSelectedUser(u);
    setResetPwNotice("");
    setFormData({
      name: u.name || "",
      email: u.email || "",
      phone: u.phone || "",
      role: u.role || "CAMPUS_ADMIN",
      campus: u.campus || "Nyagatare",
      department: u.department || "Mathematics & Sciences",
      status: u.status || "active",
      password: "",
      permissions: Array.isArray(u.permissions) && u.permissions.length > 0
        ? u.permissions
        : [...(DEFAULT_ROLE_PERMS[u.role] || [])],
    });
    setIsEditOpen(true);
  };

  const openDelete = (u) => {
    setSelectedUser(u);
    setIsDeleteOpen(true);
  };

  const handleResetPassword = async (targetUser = selectedUser) => {
    if (!targetUser) return;
    const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%";
    let newPw = "GSN-";
    for (let i = 0; i < 8; i++) {
      newPw += chars.charAt(Math.floor(Math.random() * chars.length));
    }

    try {
      setIsSubmitting(true);
      const res = await userAPI.resetPassword(targetUser.id, newPw);
      if (res?.success) {
        if (isEditOpen) setResetPwNotice(newPw);
        handleCopy(newPw, `Temporary password for ${targetUser.name}`);
        toast.success(`Password reset for ${targetUser.name}. Temporary password: ${newPw}`);
      } else {
        toast.error(res?.message || "Failed to reset password.");
      }
    } catch (err) {
      toast.error("Error resetting password: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (targetUser) => {
    if (targetUser.id === currentUser?.id) {
      toast.error("You cannot deactivate your own active System Administrator session.");
      return;
    }
    const nextStatus = targetUser.status === "active" ? "inactive" : "active";
    try {
      const res = await userAPI.toggleStatus(targetUser.id, nextStatus);
      if (res?.success) {
        toast.success(
          `${targetUser.name}'s account has been ${nextStatus === "active" ? "activated" : "deactivated"}.`
        );
        fetchData();
      } else {
        toast.error(res?.message || "Could not update status.");
      }
    } catch (err) {
      toast.error("Status update failed: " + err.message);
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.password) {
      toast.error("Please fill required fields including initial password.");
      return;
    }
    try {
      setIsSubmitting(true);
      const res = await userAPI.create({
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        campus: formData.campus || "Nyagatare",
        department: formData.role === "TEACHER" ? formData.department : null,
        role: formData.role,
        status: formData.status,
        permissions: formData.permissions,
        password: formData.password,
      });

      if (res?.success) {
        toast.success(`${roleLabel(formData.role)} account created! First-login password reset enforced.`);
        setIsCreateOpen(false);
        fetchData();
      } else {
        toast.error(res?.message || "Failed to create account.");
      }
    } catch (err) {
      toast.error("Error creating user: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!selectedUser) return;
    try {
      setIsSubmitting(true);
      const res = await userAPI.update(selectedUser.id, {
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        campus: formData.campus || "Nyagatare",
        department: formData.role === "TEACHER" ? formData.department : null,
        role: formData.role,
        status: formData.status,
        permissions: formData.permissions,
      });

      if (res?.success) {
        toast.success(`Updated user account & permissions for ${formData.name}.`);
        setIsEditOpen(false);
        fetchData();
      } else {
        toast.error(res?.message || "Update failed.");
      }
    } catch (err) {
      toast.error("Error updating user: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!selectedUser) return;
    try {
      setIsSubmitting(true);
      const res = await userAPI.delete(selectedUser.id);
      if (res?.success) {
        toast.success(`User account "${selectedUser.name}" removed.`);
        setIsDeleteOpen(false);
        fetchData();
      } else {
        toast.error(res?.message || "Delete failed.");
      }
    } catch (err) {
      toast.error("Delete failed: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      String(u.name || "").toLowerCase().includes(search.toLowerCase()) ||
      String(u.email || "").toLowerCase().includes(search.toLowerCase()) ||
      String(u.phone || "").toLowerCase().includes(search.toLowerCase());
    const matchesRole = roleFilter === "ALL" || u.role === roleFilter;
    const matchesStatus = statusFilter === "all" || u.status === statusFilter;
    return matchesSearch && matchesRole && matchesStatus;
  });

  const activeCount = users.filter((u) => u.status === "active").length;
  const schoolAdminCount = users.filter((u) => u.role === "CAMPUS_ADMIN").length;
  const teacherCount = users.filter((u) => u.role === "TEACHER").length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">User Accounts & Access Management</h1>
          <p className="text-sm text-muted-foreground">
            Register School Administrators and Teachers, assign permissions, activate/deactivate accounts, and reset passwords.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => openCreate("TEACHER")}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground shadow-sm hover:bg-muted transition-all cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Register Teacher
          </button>
          <button
            onClick={() => openCreate("CAMPUS_ADMIN")}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-[color:var(--uk-blue)] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[color:var(--uk-blue)]/90 transition-all active:scale-95 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Register School Admin
          </button>
        </div>
      </div>

      {/* Role Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Total Accounts</div>
            <div className="text-xl font-bold text-foreground">{users.length}</div>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">School Admins</div>
            <div className="text-xl font-bold text-foreground">{schoolAdminCount}</div>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600">
            <UserCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Teachers</div>
            <div className="text-xl font-bold text-foreground">{teacherCount}</div>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600">
            <UserX className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Active / Inactive</div>
            <div className="text-xl font-bold text-foreground">
              {activeCount} / {users.length - activeCount}
            </div>
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-border bg-card p-4 shadow-sm">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by name, email, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-md border border-border bg-background pl-9 pr-3 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground focus:border-primary focus:outline-none"
          >
            <option value="ALL">All User Roles</option>
            <option value="CAMPUS_ADMIN">School Administrators</option>
            <option value="TEACHER">Teachers</option>
            <option value="SUPER_ADMIN">System Administrators</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Deactivated Only</option>
          </select>
        </div>
      </div>

      {/* Users Table */}
      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3">User Account</th>
                <th className="px-4 py-3">Role & Department</th>
                <th className="px-4 py-3">Permissions</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loading ? (
                <tr>
                  <td colSpan="5" className="py-12 text-center text-muted-foreground">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-primary" />
                    Loading user directory...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan="5" className="py-12 text-center text-muted-foreground">
                    No user accounts matched your filter criteria.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                          {u.name?.charAt(0) || "U"}
                        </div>
                        <div>
                          <div className="font-semibold text-foreground">{u.name}</div>
                          <div className="flex items-center gap-1 text-xs text-muted-foreground">
                            <span>{u.email}</span>
                            <button
                              onClick={() => handleCopy(u.email, "Email")}
                              className="text-muted-foreground hover:text-foreground cursor-pointer"
                              title="Copy email"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${roleBadge(
                          u.role
                        )}`}
                      >
                        {roleLabel(u.role)}
                      </span>
                      <div className="text-[11px] text-muted-foreground mt-1">
                        {u.department || u.campus || "G.S NYAGATARE"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {(u.permissions || []).slice(0, 3).map((perm) => (
                          <span key={perm} className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                            {PERMISSION_LABELS[perm] || perm}
                          </span>
                        ))}
                        {(u.permissions || []).length > 3 && (
                          <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                            +{(u.permissions || []).length - 3} more
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          u.status === "active"
                            ? "bg-emerald-500/10 text-emerald-600"
                            : "bg-red-500/10 text-red-600"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            u.status === "active" ? "bg-emerald-500" : "bg-red-500"
                          }`}
                        />
                        {u.status === "active" ? "Active" : "Deactivated"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleToggleStatus(u)}
                          disabled={u.id === currentUser?.id}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card transition-colors cursor-pointer disabled:opacity-40 ${
                            u.status === "active"
                              ? "text-amber-600 hover:bg-amber-500/10"
                              : "text-emerald-600 hover:bg-emerald-500/10"
                          }`}
                          title={u.status === "active" ? "Deactivate Account" : "Activate Account"}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleResetPassword(u)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:text-amber-600 hover:bg-amber-500/10 transition-colors cursor-pointer"
                          title="Reset Password"
                        >
                          <Key className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => openEdit(u)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                          title="Edit User & Permissions"
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => openDelete(u)}
                          disabled={u.id === currentUser?.id}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer disabled:opacity-40"
                          title="Delete Account"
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

      {/* Create Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-lg font-bold text-foreground">Register Staff User Account</h2>
              <button onClick={() => setIsCreateOpen(false)} className="text-muted-foreground hover:text-foreground cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Account Role *</label>
                  <select
                    value={formData.role}
                    onChange={(e) => handleRoleChange(e.target.value)}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                  >
                    {ROLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Jean Paul Habimana"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Email Address *</label>
                  <input
                    type="email"
                    required
                    placeholder="name@gsnyagatare.rw"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Phone Number</label>
                  <input
                    type="tel"
                    placeholder="+250 788 123 456"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                {formData.role === "TEACHER" && (
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-semibold text-muted-foreground">Academic Department / Subject Area</label>
                    <select
                      value={formData.department}
                      onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                    >
                      {departments.length > 0 ? (
                        departments.map((d) => (
                          <option key={d.id} value={d.name}>{d.name}</option>
                        ))
                      ) : (
                        <>
                          <option value="Mathematics & Sciences">Mathematics & Sciences</option>
                          <option value="Languages & Humanities">Languages & Humanities</option>
                          <option value="Primary Section">Primary Section</option>
                        </>
                      )}
                    </select>
                  </div>
                )}

                <div className="space-y-1 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-muted-foreground">Initial Password *</label>
                    <button
                      type="button"
                      onClick={generatePassword}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[color:var(--uk-blue)] hover:underline cursor-pointer"
                    >
                      <Key className="h-3 w-3" /> Generate Secure Password
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="Generate or enter temporary password"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground font-mono focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
                <span className="text-xs font-bold text-foreground block">Assigned Permissions</span>
                <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
                  {ALL_ASSIGNABLE_PERMS.map((perm) => (
                    <label key={perm} className="flex items-center gap-2 text-[11px] text-muted-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.permissions.includes(perm)}
                        onChange={() => toggleFormPermission(perm)}
                        className="rounded border-border"
                      />
                      <span>{PERMISSION_LABELS[perm]}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="rounded-md border border-border px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-muted cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 rounded-md bg-[color:var(--uk-blue)] px-4 py-2 text-sm font-semibold text-white hover:bg-[color:var(--uk-blue)]/90 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {isEditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-lg font-bold text-foreground">Manage User Account & Permissions</h2>
              <button onClick={() => setIsEditOpen(false)} className="text-muted-foreground hover:text-foreground cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            {resetPwNotice && (
              <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 flex items-center justify-between">
                <span>Temporary Password: <strong className="font-mono">{resetPwNotice}</strong></span>
                <button onClick={() => handleCopy(resetPwNotice, "Temporary password")} className="underline font-semibold cursor-pointer">Copy</button>
              </div>
            )}

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Account Role</label>
                  <select
                    value={formData.role}
                    onChange={(e) => handleRoleChange(e.target.value)}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                  >
                    {ROLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Account Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Deactivated</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Full Name</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Email Address</label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Phone</label>
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                  />
                </div>

                {formData.role === "TEACHER" && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Department</label>
                    <input
                      type="text"
                      value={formData.department}
                      onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
                <span className="text-xs font-bold text-foreground block">User Permissions</span>
                <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
                  {ALL_ASSIGNABLE_PERMS.map((perm) => (
                    <label key={perm} className="flex items-center gap-2 text-[11px] text-muted-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.permissions.includes(perm)}
                        onChange={() => toggleFormPermission(perm)}
                        className="rounded border-border"
                      />
                      <span>{PERMISSION_LABELS[perm]}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-border bg-muted/30 p-3 flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-foreground block">Reset User Password</span>
                  <span className="text-[11px] text-muted-foreground">Generate & copy a temporary password</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleResetPassword(selectedUser)}
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
                >
                  <Key className="h-3.5 w-3.5" /> Reset Password
                </button>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsEditOpen(false)}
                  className="rounded-md border border-border px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-muted cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 rounded-md bg-[color:var(--uk-blue)] px-4 py-2 text-sm font-semibold text-white hover:bg-[color:var(--uk-blue)]/90 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {isDeleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-3 text-destructive">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-foreground">Delete User Account</h2>
                <p className="text-xs text-muted-foreground">This action cannot be undone</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              Permanently remove <strong className="text-foreground">{selectedUser?.name}</strong> ({selectedUser?.email})? Consider deactivating the account instead to preserve audit history.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setIsDeleteOpen(false)}
                className="rounded-md border border-border px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteConfirm}
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 rounded-md bg-destructive px-4 py-2 text-sm font-semibold text-white hover:bg-destructive/90 cursor-pointer"
              >
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                Delete User
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
