import { useState, useEffect } from "react";
import { Megaphone, Plus, Calendar, Trash2, X, ShieldAlert, Loader2, Pencil, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { announcementAPI } from "@/lib/api";

export default function Announcements() {
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({ title: "", message: "" });

  const fetchAnnouncements = async () => {
    try {
      setLoading(true);
      const res = await announcementAPI.getAll();
      if (res?.success) {
        setAnnouncements(res.announcements || []);
      }
    } catch (err) {
      toast.error("Failed to synchronize announcements board: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnnouncements();
  }, []);

  const globalNotices = announcements.filter((a) => a.campus === "All");
  const campusNotices = announcements.filter((a) => a.campus !== "All");

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title || !formData.message) {
      toast.error("Please fill in both the title and message fields.");
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        const res = await announcementAPI.update(editingId, {
          title: formData.title,
          message: formData.message,
        });
        if (res?.success) {
          toast.success("Campus notice successfully updated!");
          setIsModalOpen(false);
          setEditingId(null);
          setFormData({ title: "", message: "" });
          fetchAnnouncements();
        }
      } else {
        const res = await announcementAPI.create({
          title: formData.title,
          message: formData.message,
        });
        if (res?.success) {
          toast.success("Campus notice successfully published to faculty and student portal feeds!");
          setIsModalOpen(false);
          setFormData({ title: "", message: "" });
          fetchAnnouncements();
        }
      }
    } catch (err) {
      toast.error(`Operation failed: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (id) => {
    try {
      const res = await announcementAPI.approve(id);
      if (res?.success) {
        toast.success("Announcement approved for school-wide distribution!");
        fetchAnnouncements();
      }
    } catch (err) {
      toast.error("Approval failed: " + err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this notice? It cannot be brought back.")) return;
    try {
      const res = await announcementAPI.delete(id);
      if (res?.success) {
        toast.success("Notice archived successfully.");
        fetchAnnouncements();
      } else {
        toast.error(res?.message || "Notice failed to archive.");
      }
    } catch (err) {
      toast.error("Archive transaction error: " + err.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Announcements Board</h1>
          <p className="text-sm text-muted-foreground">Review central directives and publish campus-specific bulletins for students and teachers.</p>
        </div>
        <button
          onClick={() => {
            setEditingId(null);
            setFormData({ title: "", message: "" });
            setIsModalOpen(true);
          }}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-transform active:scale-95 cursor-pointer shadow-sm"
        >
          <Plus className="h-4 w-4" /> Publish Bulletin
        </button>
      </div>

      {/* Central / Super Admin Instructions Stream */}
      <div className="space-y-3">
        <h2 className="text-xs font-extrabold uppercase tracking-widest text-muted-foreground">Central Office Directives</h2>
        {globalNotices.map((n) => (
          <div key={n.id} className="rounded-xl border border-[color:var(--uk-blue)] bg-[color:var(--uk-blue)]/5 p-5 shadow-sm space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4.5 w-4.5 text-[color:var(--uk-blue)] animate-pulse" />
                <h3 className="text-sm font-bold text-foreground">{n.title}</h3>
              </div>
              <span className="text-[10px] text-muted-foreground font-semibold flex items-center gap-1">
                <Calendar className="h-3 w-3" /> {n.date}
              </span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">{n.message}</p>
            <div className="text-[10px] font-bold text-[color:var(--uk-blue)]">Sender: {n.sender}</div>
          </div>
        ))}
      </div>

      {/* School-wide Stream & Pending Approvals */}
      <div className="space-y-3 pt-2">
        <h2 className="text-xs font-extrabold uppercase tracking-widest text-muted-foreground">School-Wide Bulletins & Teacher Submissions</h2>
        {campusNotices.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-10 text-center text-muted-foreground">
            No school-wide bulletins currently active.
          </div>
        ) : (
          campusNotices.map((n) => (
            <div key={n.id} className="relative rounded-xl border border-border bg-card p-5 shadow-sm transition-all hover:border-primary/45">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-foreground">{n.title}</h3>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        n.status === "pending"
                          ? "bg-amber-500/15 text-amber-600"
                          : "bg-emerald-500/15 text-emerald-600"
                      }`}
                    >
                      {n.status === "pending" ? "Pending Head Teacher Approval" : "Approved"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed max-w-4xl">{n.message}</p>
                  <span className="text-[10px] font-bold text-primary block pt-1">Publisher: {n.sender}</span>
                </div>

                <div className="flex items-center gap-2 sm:self-start">
                  {n.status === "pending" && (
                    <button
                      onClick={() => handleApprove(n.id)}
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3 w-3" /> Approve
                    </button>
                  )}
                  <div className="text-[10px] text-muted-foreground flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>{n.date}</span>
                  </div>
                  
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        setEditingId(n.id);
                        setFormData({ title: n.title, message: n.message });
                        setIsModalOpen(true);
                      }}
                      className="p-1.5 rounded-md border border-border hover:text-primary hover:border-primary transition-colors cursor-pointer"
                      title="Edit Notice"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(n.id)}
                      className="p-1.5 rounded-md border border-border hover:text-[color:var(--risk-high)] hover:border-[color:var(--risk-high)] transition-colors cursor-pointer"
                      title="Archive Notice"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* ========================================================================= */}
      {/* 🚀 MODAL: CREATE / EDIT BULLETIN */}
      {/* ========================================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setIsModalOpen(false)} />
          <div className="relative w-full max-w-md transform rounded-2xl border border-border bg-card p-6 shadow-2xl transition-all animate-in fade-in zoom-in-95 duration-200">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute right-4 top-4 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent p-1 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-4 flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-primary" />
              <div>
                <h3 className="text-lg font-bold text-foreground">
                  {editingId ? "Edit Local Bulletin" : "Create Local Bulletin"}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {editingId ? "Modify your local campus announcement bulletin details." : "Publish announcements to your specific campus users."}
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Bulletin Title *</label>
                <input
                  type="text"
                  name="title"
                  required
                  placeholder="e.g. Mid-Term Test Schedule"
                  value={formData.title}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Bulletin Message *</label>
                <textarea
                  name="message"
                  required
                  rows={4}
                  placeholder="Enter the bulletin notice message for local students and teachers..."
                  value={formData.message}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none resize-none"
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
                  className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer shadow-sm transition-transform active:scale-95 disabled:opacity-60"
                >
                  {saving ? (
                    <><Loader2 className="h-3.5 w-3.5 animate-spin" /> {editingId ? "Updating..." : "Publishing..."}</>
                  ) : (
                    editingId ? "Update Bulletin" : "Publish Bulletin"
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
