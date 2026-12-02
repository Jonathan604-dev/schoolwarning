import { useState, useEffect, useMemo, useCallback } from "react";
import { useAuthStore } from "@/stores/authStore";
import { useModuleStore } from "@/stores/moduleStore";
import { ROLES } from "@/constants/roles";
import { authAPI, departmentAPI } from "@/lib/api";
import { socket } from "@/lib/socket";
import {
  User,
  Phone,
  Mail,
  Award,
  MapPin,
  Key,
  Save,
  Shield,
  Loader2,
  RefreshCw,
  Wifi,
  WifiOff,
  BookOpen,
  Building2,
  RotateCcw,
  Trash2,
  CheckCircle2,
  Eye,
  EyeOff,
} from "lucide-react";
import { toast } from "sonner";
import { Link } from "react-router-dom";

const PROFILE_CACHE_TTL_MS = 60 * 1000;

function readCached(key) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.ts && Date.now() - parsed.ts < PROFILE_CACHE_TTL_MS) {
      return parsed.value;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCached(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), value }));
  } catch {
    // ignore storage errors
  }
}

function clearCached(key) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

function ProfileSkeleton() {
  return (
    <div className="grid gap-6 md:grid-cols-3 animate-pulse" aria-label="Loading profile">
      <div className="rounded-xl border border-border bg-card p-6 space-y-4 flex flex-col items-center">
        <div className="h-24 w-24 rounded-full bg-muted" />
        <div className="h-5 w-40 rounded bg-muted" />
        <div className="h-5 w-24 rounded-full bg-muted" />
        <div className="w-full space-y-2.5 pt-4 border-t border-border/60">
          <div className="h-3.5 w-full rounded bg-muted" />
          <div className="h-3.5 w-5/6 rounded bg-muted" />
          <div className="h-3.5 w-4/5 rounded bg-muted" />
        </div>
        <div className="h-9 w-full rounded-md bg-muted" />
      </div>

      <div className="md:col-span-2 space-y-6">
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <div className="h-5 w-48 rounded bg-muted" />
          <div className="grid sm:grid-cols-2 gap-4">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="space-y-1.5">
                <div className="h-3 w-24 rounded bg-muted" />
                <div className="h-9 w-full rounded-md bg-muted" />
              </div>
            ))}
          </div>
          <div className="h-20 w-full rounded-md bg-muted" />
          <div className="flex justify-end gap-2">
            <div className="h-9 w-24 rounded-md bg-muted" />
            <div className="h-9 w-40 rounded-md bg-muted" />
          </div>
        </div>
      </div>
    </div>
  );
}

const mapProfileToForm = (u) => ({
  name: u?.name || "",
  email: u?.email || "",
  phone: u?.phone || "",
  department: u?.department || "",
  campus: u?.campus || "",
  qualification: u?.qualification || "",
  bio: u?.bio || "",
});

export default function Profile() {
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);
  const changePassword = useAuthStore((s) => s.changePassword);
  const { modules, fetchModules } = useModuleStore();

  const uid = user?.id || "anon";
  const cacheKey = `GSN_profile_cache_${uid}`;

  const [departments, setDepartments] = useState(
    () => readCached(cacheKey)?.departments || []
  );
  const [loadingProfile, setLoadingProfile] = useState(() => !readCached(cacheKey));
  const [refreshing, setRefreshing] = useState(false);
  const [socketConnected, setSocketConnected] = useState(() => Boolean(socket.connected));

  const [savedSnapshot, setSavedSnapshot] = useState(() => mapProfileToForm(user));
  const [formData, setFormData] = useState(() => mapProfileToForm(user));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Inline password update state
  const [pwForm, setPwForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const syncProfile = useCallback(
    async ({ silent = false, bustCache = false } = {}) => {
      if (bustCache) clearCached(cacheKey);
      const cached = !bustCache ? readCached(cacheKey) : null;
      if (cached) {
        if (cached.departments) setDepartments(cached.departments);
        if (cached.profile) {
          const mapped = mapProfileToForm(cached.profile);
          setSavedSnapshot(mapped);
          setFormData(mapped);
        }
        setLoadingProfile(false);
        if (!silent) return;
      }

      if (silent || cached) setRefreshing(true);
      else setLoadingProfile(true);

      try {
        const [meRes, deptRes] = await Promise.all([
          authAPI.getMe(),
          departmentAPI.getAll().catch(() => null),
        ]);

        const nextDepts =
          deptRes?.success && Array.isArray(deptRes.departments)
            ? deptRes.departments
            : [];
        if (nextDepts.length > 0) setDepartments(nextDepts);

        if (meRes?.success && meRes.user) {
          const normalized = {
            ...meRes.user,
            role: meRes.user.role ? meRes.user.role.toLowerCase() : user?.role || "",
          };
          useAuthStore.setState({ user: normalized });
          const mapped = mapProfileToForm(normalized);
          setSavedSnapshot(mapped);
          setFormData(mapped);
          writeCached(cacheKey, { profile: normalized, departments: nextDepts });
        }
      } catch (err) {
        if (!cached) {
          toast.error(err?.message || "Failed to load profile from database.");
        }
      } finally {
        setLoadingProfile(false);
        setRefreshing(false);
      }
    },
    [cacheKey, user?.role]
  );

  useEffect(() => {
    syncProfile();
    if (user?.role === ROLES.TEACHER) {
      fetchModules();
    }
  }, [syncProfile, user?.role, fetchModules]);

  useEffect(() => {
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    const onDbChange = (e) => {
      const type = e?.detail?.type;
      if (
        type === "user_change" ||
        type === "department_change" ||
        type === "module_change"
      ) {
        syncProfile({ silent: true, bustCache: true });
        if (user?.role === ROLES.TEACHER) {
          fetchModules({ silent: true, bustCache: true });
        }
      }
    };
    window.addEventListener("GSN_db_change", onDbChange);
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      window.removeEventListener("GSN_db_change", onDbChange);
    };
  }, [syncProfile, user?.role, fetchModules]);

  const isDirty = useMemo(
    () =>
      Object.keys(savedSnapshot).some(
        (k) => String(formData[k] ?? "") !== String(savedSnapshot[k] ?? "")
      ),
    [formData, savedSnapshot]
  );

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleReset = () => {
    setFormData(savedSnapshot);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.phone.trim() || !formData.email.trim()) {
      toast.error("Full Name, Email Address, and Phone Number are required.");
      return;
    }

    setSaving(true);
    const result = await updateUser({
      name: formData.name.trim(),
      email: formData.email.trim(),
      phone: formData.phone.trim(),
      department: formData.department.trim() || null,
      campus: formData.campus.trim() || undefined,
      qualification: formData.qualification.trim(),
      bio: formData.bio.trim(),
    });
    setSaving(false);

    if (result.ok) {
      const mapped = mapProfileToForm(result.user);
      setSavedSnapshot(mapped);
      setFormData(mapped);
      writeCached(cacheKey, { profile: result.user, departments });
      toast.success("Profile changes saved to database!");
    } else {
      toast.error(result.error || "Failed to update profile.");
    }
  };

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please choose a valid image file (PNG, JPG, WebP).");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Profile image size exceeds the 10MB maximum limit.");
      return;
    }

    setUploading(true);
    const toastId = toast.loading("Saving profile photo...");

    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target?.result;
      if (!base64) {
        setUploading(false);
        toast.error("Could not read selected image.", { id: toastId });
        return;
      }
      const result = await updateUser({
        name: formData.name.trim() || user?.name,
        phone: formData.phone.trim() || user?.phone,
        avatar: base64,
      });
      setUploading(false);
      if (result.ok) {
        writeCached(cacheKey, { profile: result.user, departments });
        toast.success("Profile photo updated!", { id: toastId });
      } else {
        toast.error(result.error || "Failed to upload avatar.", { id: toastId });
      }
    };
    reader.onerror = () => {
      setUploading(false);
      toast.error("Failed to read image file.", { id: toastId });
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = async () => {
    if (!user?.avatar) return;
    setUploading(true);
    const result = await updateUser({
      name: formData.name.trim() || user?.name,
      phone: formData.phone.trim() || user?.phone,
      removeAvatar: true,
    });
    setUploading(false);
    if (result.ok) {
      writeCached(cacheKey, { profile: result.user, departments });
      toast.success("Profile photo removed.");
    } else {
      toast.error(result.error || "Failed to remove photo.");
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!pwForm.currentPassword || !pwForm.newPassword) {
      toast.error("Enter both your current and new password.");
      return;
    }
    if (pwForm.newPassword.length < 6) {
      toast.error("New password must be at least 6 characters.");
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      toast.error("New password and confirmation do not match.");
      return;
    }

    setSavingPassword(true);
    const res = await changePassword(pwForm.currentPassword, pwForm.newPassword);
    setSavingPassword(false);

    if (res.ok) {
      toast.success("Password updated successfully!");
      setPwForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } else {
      toast.error(res.error || "Failed to change password.");
    }
  };

  const roleConfig = useMemo(() => {
    switch (user?.role) {
      case ROLES.SUPER_ADMIN:
        return {
          title: "System Administrator",
          scope: "Platform Governance & Security Control",
          accentColor:
            "bg-[color:var(--uk-red)]/15 text-[color:var(--uk-red)] border-[color:var(--uk-red)]/30",
        };
      case ROLES.CAMPUS_ADMIN:
        return {
          title: "School Administrator (Head Teacher)",
          scope: "School Administration & Oversight",
          accentColor:
            "bg-[color:var(--uk-blue)]/15 text-[color:var(--uk-blue)] border-[color:var(--uk-blue)]/30",
        };
      case ROLES.TEACHER:
        return {
          title: "Teacher",
          scope: user?.department || "Assigned Teaching Staff",
          accentColor:
            "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
        };
      default:
        return {
          title: "Academic Staff",
          scope: user?.department || "G.S. Nyagatare Portal",
          accentColor: "bg-muted text-muted-foreground border-border",
        };
    }
  }, [user?.role, user?.department]);

  const departmentOptions = useMemo(() => {
    const set = new Set(departments.map((d) => d.name).filter(Boolean));
    if (formData.department) set.add(formData.department);
    return Array.from(set);
  }, [departments, formData.department]);

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              My Profile &amp; Account Settings
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                socketConnected
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                  : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
              }`}
              title={socketConnected ? "Socket.io connected" : "Socket.io disconnected"}
            >
              {socketConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {socketConnected ? "Live Sync" : "Offline"}
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Update your personal details, department, contact phone, profile photo, and password directly in the database.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            syncProfile({ silent: true, bustCache: true });
            if (user?.role === ROLES.TEACHER) {
              fetchModules({ silent: true, bustCache: true });
            }
          }}
          disabled={refreshing}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50 cursor-pointer self-start sm:self-center"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {loadingProfile && !user ? (
        <ProfileSkeleton />
      ) : (
        <div className="grid gap-6 md:grid-cols-3 items-start">
          {/* Left Side: Identity Card */}
          <div className="rounded-xl border border-border bg-card p-6 shadow-sm flex flex-col items-center text-center space-y-4">
            <div className="relative group shrink-0">
              <input
                type="file"
                id="avatar-input"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarChange}
              />
              <label
                htmlFor="avatar-input"
                className="relative flex h-24 w-24 items-center justify-center rounded-full bg-primary/10 text-primary border-4 border-background shadow-lg overflow-hidden cursor-pointer group"
              >
                {user?.avatar ? (
                  <img
                    src={user.avatar}
                    alt={user?.name || "Profile Avatar"}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-3xl font-extrabold">
                    {user?.name?.[0] || "U"}
                  </span>
                )}

                {uploading ? (
                  <div className="absolute inset-0 bg-black/60 opacity-100 flex flex-col items-center justify-center text-[9px] font-bold text-white uppercase tracking-wider text-center p-1 leading-tight">
                    <Loader2 className="h-5 w-5 animate-spin mb-1 text-primary-foreground" />
                    Saving...
                  </div>
                ) : (
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col items-center justify-center text-[9px] font-bold text-white uppercase tracking-wider text-center p-1 leading-tight">
                    Change photo
                  </div>
                )}
              </label>
              <div className="absolute bottom-0 right-0 rounded-full bg-primary p-1.5 text-primary-foreground shadow-md pointer-events-none z-10">
                <Shield className="h-4 w-4" />
              </div>
            </div>

            {user?.avatar && (
              <button
                type="button"
                disabled={uploading}
                onClick={handleRemoveAvatar}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:underline cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="h-3 w-3" /> Remove Photo
              </button>
            )}

            <div>
              <h2 className="text-lg font-bold text-foreground leading-snug">
                {user?.name}
              </h2>
              <p className="text-xs text-muted-foreground">{user?.email}</p>
              <div className="mt-2 flex items-center justify-center gap-1.5 flex-wrap">
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${roleConfig.accentColor}`}
                >
                  {roleConfig.title}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" /> {user?.status || "active"}
                </span>
              </div>
            </div>

            <div className="w-full border-t border-border/60 pt-4 space-y-2.5 text-xs text-muted-foreground text-left">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-primary shrink-0" />
                <span className="truncate">
                  Department:{" "}
                  <strong className="text-foreground">
                    {user?.department || "Not specified"}
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-primary shrink-0" />
                <span className="truncate">
                  Campus:{" "}
                  <strong className="text-foreground">
                    {user?.campus || "Nyagatare"}
                  </strong>
                </span>
              </div>
              {user?.phone && (
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-primary shrink-0" />
                  <strong className="text-foreground">{user.phone}</strong>
                </div>
              )}
              {user?.role === ROLES.TEACHER && (
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-secondary shrink-0" />
                  <span>
                    Assigned Classes:{" "}
                    <strong className="text-foreground">{modules.length}</strong>
                  </span>
                </div>
              )}
            </div>

            <div className="w-full border-t border-border/60 pt-4">
              <Link
                to="/change-password"
                className="inline-flex w-full h-9 items-center justify-center gap-2 rounded-md border border-border bg-accent text-xs font-semibold text-foreground hover:bg-accent/80 transition-colors"
              >
                <Key className="h-3.5 w-3.5 text-muted-foreground" /> Full Security Screen
              </Link>
            </div>
          </div>

          {/* Right Side: Editable Forms */}
          <div className="md:col-span-2 space-y-6">
            {/* Personal & Teaching Details Form */}
            <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between border-b border-border pb-3 gap-2">
                <div className="flex items-center gap-2">
                  <User className="h-5 w-5 text-primary" />
                  <h3 className="text-base font-bold text-foreground">
                    Personal &amp; Teaching Information
                  </h3>
                </div>
                {isDirty && (
                  <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                    Unsaved changes
                  </span>
                )}
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1">
                      Full Name *
                    </label>
                    <div className="relative">
                      <User className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                      <input
                        type="text"
                        name="name"
                        required
                        value={formData.name}
                        onChange={handleInputChange}
                        className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1">
                      Email Address *
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                      <input
                        type="email"
                        name="email"
                        required
                        value={formData.email}
                        onChange={handleInputChange}
                        className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1">
                      Phone Number *
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                      <input
                        type="tel"
                        name="phone"
                        required
                        placeholder="+250 788 ..."
                        value={formData.phone}
                        onChange={handleInputChange}
                        className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1">
                      Department / Specialty
                    </label>
                    <div className="relative">
                      <Building2 className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                      {departmentOptions.length > 0 ? (
                        <select
                          name="department"
                          value={formData.department}
                          onChange={handleInputChange}
                          className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
                        >
                          <option value="">Select department...</option>
                          {departmentOptions.map((dept) => (
                            <option key={dept} value={dept}>
                              {dept}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          name="department"
                          placeholder="e.g. Mathematics & Sciences"
                          value={formData.department}
                          onChange={handleInputChange}
                          className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
                        />
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1">
                      Campus
                    </label>
                    <div className="relative">
                      <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                      <input
                        type="text"
                        name="campus"
                        placeholder="e.g. Nyagatare"
                        value={formData.campus}
                        onChange={handleInputChange}
                        className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1">
                      Qualification / Title
                    </label>
                    <div className="relative">
                      <Award className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                      <input
                        type="text"
                        name="qualification"
                        placeholder="e.g. B.Ed in Mathematics"
                        value={formData.qualification}
                        onChange={handleInputChange}
                        className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Bio / Office Hours Note
                  </label>
                  <textarea
                    rows={3}
                    name="bio"
                    placeholder="Add office hours, subject focus, or brief biography..."
                    value={formData.bio}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground resize-none focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border/60">
                  <button
                    type="button"
                    disabled={!isDirty || saving || uploading}
                    onClick={handleReset}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-semibold text-muted-foreground hover:text-foreground disabled:opacity-40 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset
                  </button>
                  <button
                    type="submit"
                    disabled={!isDirty || saving || uploading}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/95 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Saving...
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" /> Save Profile Changes
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>

            {/* Security: Change Password */}
            <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <Key className="h-5 w-5 text-primary" />
                  <h3 className="text-base font-bold text-foreground">
                    Update Account Password
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPasswords((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  {showPasswords ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" /> Hide
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" /> Show
                    </>
                  )}
                </button>
              </div>

              <form onSubmit={handleChangePassword} className="grid sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Current Password *
                  </label>
                  <input
                    type={showPasswords ? "text" : "password"}
                    required
                    value={pwForm.currentPassword}
                    onChange={(e) =>
                      setPwForm({ ...pwForm, currentPassword: e.target.value })
                    }
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    New Password (min 6) *
                  </label>
                  <input
                    type={showPasswords ? "text" : "password"}
                    required
                    minLength={6}
                    value={pwForm.newPassword}
                    onChange={(e) =>
                      setPwForm({ ...pwForm, newPassword: e.target.value })
                    }
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    Confirm New Password *
                  </label>
                  <input
                    type={showPasswords ? "text" : "password"}
                    required
                    minLength={6}
                    value={pwForm.confirmPassword}
                    onChange={(e) =>
                      setPwForm({ ...pwForm, confirmPassword: e.target.value })
                    }
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3 flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-primary bg-primary/10 px-4 text-xs font-bold text-primary hover:bg-primary hover:text-primary-foreground transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {savingPassword ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Updating...
                      </>
                    ) : (
                      <>
                        <Key className="h-3.5 w-3.5" /> Update Password
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
