import { useEffect, useState } from "react";
import { Megaphone, Plus, Calendar, Trash2, Globe, Mail, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { announcementAPI, campusAPI } from "@/lib/api";

export default function Announcements() {
  const [announcements, setAnnouncements] = useState([]);
  const [campuses, setCampuses] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    title: "",
    message: "",
    target: "all",
  });

  useEffect(() => {
    const loadData = async () => {
      try {
        const [annRes, campusRes] = await Promise.all([announcementAPI.getAll(), campusAPI.getAll()]);
        if (annRes?.success) {
          setAnnouncements(annRes.announcements || []);
        }
        if (campusRes?.success) {
          setCampuses(campusRes.campuses || []);
        }
      } catch (error) {
        toast.error("Failed to load announcements or campus list: " + error.message);
      }
    };

    loadData();
  }, []);

  const getCampusName = (id) => {
    if (id === "all") return "All Campuses";
    return campuses.find((c) => c.id === id)?.name || "All Campuses";
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title || !formData.message) {
      toast.error("Please fill in both the title and the message.");
      return;
    }

    try {
      setSaving(true);
      const response = await announcementAPI.create({
        title: formData.title,
        message: formData.message,
        campus: formData.target === "all" ? "All" : formData.target,
        sender: "Super Admin",
        status: "Published",
      });

      if (response?.success) {
        toast.success("Announcement successfully broadcasted and published!");
        setIsModalOpen(false);
        setFormData({ title: "", message: "", target: "all" });
        const updated = await announcementAPI.getAll();
        setAnnouncements(updated?.announcements || []);
      }
    } catch (error) {
      toast.error("Failed to publish announcement: " + error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this announcement? It cannot be brought back.")) return;
    try {
      await announcementAPI.delete(id);
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
      toast.success("Announcement archived successfully.");
    } catch (error) {
      toast.error("Failed to archive announcement: " + error.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Announcements Board</h1>
          <p className="text-sm text-muted-foreground">Broadcast official notices, guidelines, and compliance rules to School Administrators (Head Teachers).</p>
        </div>
        <button
          onClick={() => {
            setFormData({ title: "", message: "", target: "all" });
            setIsModalOpen(true);
          }}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-transform active:scale-95 cursor-pointer shadow-sm"
        >
          <Plus className="h-4 w-4" /> Broadcast Notice
        </button>
      </div>

      {/* Broadcast Stream */}
      <div className="space-y-4">
        {announcements.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-10 text-center text-muted-foreground">
            No active system-wide announcements currently published.
          </div>
        ) : (
          announcements.map((a) => (
            <div key={a.id} className="relative rounded-xl border border-border bg-card p-5 shadow-sm transition-all hover:border-primary/40">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-foreground">{a.title}</h3>
                    <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${a.target === "all" || a.campus === "All"
                        ? "bg-[color:var(--uk-blue)]/10 text-[color:var(--uk-blue)]"
                        : "bg-amber-500/10 text-amber-500"
                      }`}>
                      {a.target === "all" || a.campus === "All" ? <Globe className="h-3 w-3" /> : <Mail className="h-3 w-3" />}
                      {getCampusName(a.target === "all" ? "all" : a.campus || a.target)}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed max-w-4xl">{a.message}</p>
                </div>

                <div className="flex items-center gap-2 sm:self-start">
                  <div className="text-[10px] text-muted-foreground flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>{a.createdAt}</span>
                  </div>
                  <button
                    onClick={() => handleDelete(a.id)}
                    className="p-1.5 rounded-md border border-border hover:text-[color:var(--risk-high)] hover:border-[color:var(--risk-high)] transition-colors cursor-pointer"
                    title="Archive Announcement"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* ========================================================================= */}
      {/* 🚀 MODAL: BROADCAST ANNOUNCEMENT */}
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
                <h3 className="text-lg font-bold text-foreground">Create Broadcast Announcement</h3>
                <p className="text-xs text-muted-foreground">Publish an official bulletin statement across G.S NYAGATARE portals.</p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Notice Title *</label>
                <input
                  type="text"
                  name="title"
                  required
                  placeholder="e.g. Server Maintenance Notice"
                  value={formData.title}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Target Audience *</label>
                <select
                  name="target"
                  value={formData.target}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="all">All Campuses (Universal Broadcast)</option>
                  {campuses.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Notice Body Message *</label>
                <textarea
                  name="message"
                  required
                  rows={4}
                  placeholder="Enter the message body for administrators and faculty to inspect..."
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
                    <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Broadcasting...</>
                  ) : (
                    "Broadcast Now"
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
