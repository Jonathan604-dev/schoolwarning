import { useState } from "react";
import { useAuthStore } from "@/stores/authStore";
import { ROLES } from "@/constants/roles";
import { User, Phone, Mail, Award, MapPin, Key, Save, Shield, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Link } from "react-router-dom";

export default function Profile() {
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);

  const [formData, setFormData] = useState({
    name: user?.name || "",
    phone: user?.phone || "+250 788 123 456",
    email: user?.email || "",
  });

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.phone) {
      toast.error("Name and Phone fields are required.");
      return;
    }

    setSaving(true);
    const result = await updateUser({
      name: formData.name,
      phone: formData.phone,
    });

    setSaving(false);
    if (result.ok) {
      toast.success("Profile updated successfully!");
    } else {
      toast.error(result.error || "Failed to update profile.");
    }
  };

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Strict 10MB maximum size limit
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Profile image size exceeds the 10MB maximum limit.");
      return;
    }

    setUploading(true);
    const toastId = toast.loading("Processing and uploading avatar to backend storage...");

    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target?.result;
      if (base64) {
        const result = await updateUser({
          name: formData.name,
          phone: formData.phone,
          avatar: base64
        });
        setUploading(false);
        if (result.ok) {
          toast.success("Profile image uploaded and saved successfully!", { id: toastId });
        } else {
          toast.error(result.error || "Failed to upload avatar.", { id: toastId });
        }
      }
    };
    reader.onerror = () => {
      setUploading(false);
      toast.error("Failed to read image file.", { id: toastId });
    };
    reader.readAsDataURL(file);
  };

  // Helper to resolve specific role text and badge
  const getRoleConfig = () => {
    switch (user?.role) {
      case ROLES.SUPER_ADMIN:
        return {
          title: "System Administrator",
          scope: "Platform Governance & Security Control",
          accentColor: "bg-[color:var(--uk-red)]/15 text-[color:var(--uk-red)] border-[color:var(--uk-red)]/30",
        };
      case ROLES.CAMPUS_ADMIN:
        return {
          title: "School Administrator (Head Teacher)",
          scope: "G.S NYAGATARE Main School",
          accentColor: "bg-[color:var(--uk-blue)]/15 text-[color:var(--uk-blue)] border-[color:var(--uk-blue)]/30",
        };
      case ROLES.TEACHER:
        return {
          title: "Teacher",
          scope: "G.S NYAGATARE Teaching Staff",
          accentColor: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
        };
      default:
        return {
          title: "Academic User",
          scope: "General access",
          accentColor: "bg-muted text-muted-foreground",
        };
    }
  };

  const roleConfig = getRoleConfig();

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">My Profile Settings</h1>
        <p className="text-sm text-muted-foreground">Manage your personal credentials, contact parameters, and account settings.</p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Left Side: Avatar Display Details */}
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm flex flex-col items-center text-center space-y-4">
          <div className="relative group cursor-pointer shrink-0">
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
                  alt="Profile Avatar"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-3xl font-extrabold">{user?.name?.[0] || "U"}</span>
              )}

              {/* Upload Hover Overlay / Loading */}
              {uploading ? (
                <div className="absolute inset-0 bg-black/60 opacity-100 flex flex-col items-center justify-center text-[9px] font-bold text-white uppercase tracking-wider text-center p-1 leading-tight">
                  <Loader2 className="h-5 w-5 animate-spin mb-1 text-primary-foreground" />
                  Uploading...
                </div>
              ) : (
                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col items-center justify-center text-[9px] font-bold text-white uppercase tracking-wider text-center p-1 leading-tight">
                  Upload photo
                </div>
              )}
            </label>
            <div className="absolute bottom-0 right-0 rounded-full bg-primary p-1.5 text-primary-foreground shadow-md pointer-events-none z-10">
              <Shield className="h-4 w-4" />
            </div>
          </div>

          <div>
            <h2 className="text-lg font-bold text-foreground leading-snug">{user?.name}</h2>
            <div className="mt-1 flex items-center justify-center">
              <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${roleConfig.accentColor}`}>
                {roleConfig.title}
              </span>
            </div>
          </div>

          <div className="w-full border-t border-border/60 pt-4 space-y-2.5 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-primary shrink-0" />
              <span className="truncate">Scope: **{roleConfig.scope}**</span>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-primary shrink-0" />
              <span>Campus: **Nyagatare District, Rwanda**</span>
            </div>
          </div>

          <div className="w-full border-t border-border/60 pt-4">
            <Link
              to="/change-password"
              className="inline-flex w-full h-9 items-center justify-center gap-2 rounded-md border border-border bg-accent text-xs font-semibold text-foreground hover:bg-accent/80 transition-colors"
            >
              <Key className="h-3.5 w-3.5 text-muted-foreground" /> Change Password
            </Link>
          </div>
        </div>

        {/* Right Side: Account Modification Form */}
        <div className="md:col-span-2 rounded-xl border border-border bg-card p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <User className="h-5 w-5 text-primary" />
            <h3 className="text-base font-bold text-foreground">Personal Information</h3>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1">Full Name</label>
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
              <label className="block text-xs font-semibold text-muted-foreground mb-1">Email Address (Read-only)</label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <input
                  type="email"
                  name="email"
                  disabled
                  value={formData.email}
                  className="w-full rounded-md border border-border bg-muted py-2 pl-9 pr-3 text-xs text-muted-foreground cursor-not-allowed outline-none"
                />
              </div>
              <span className="text-[9px] text-muted-foreground block mt-1">Contact system administrator to alter registered email profiles.</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1">Phone Number</label>
              <div className="relative">
                <Phone className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  name="phone"
                  required
                  value={formData.phone}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
              <button
                type="submit"
                disabled={saving || uploading}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/95 disabled:opacity-50 cursor-pointer shadow-sm transition-transform active:scale-95"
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
      </div>
    </div>
  );
}
