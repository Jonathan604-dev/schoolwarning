import { useEffect, useState, useMemo, useCallback } from "react";
import {
  Megaphone,
  Calendar,
  Loader2,
  Search,
  RefreshCw,
  Wifi,
  WifiOff,
  Plus,
  X,
  Edit2,
  Trash2,
  CheckCircle2,
  Clock,
  BookOpen,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";
import { announcementAPI } from "@/lib/api";
import { useModuleStore } from "@/stores/moduleStore";
import { useAuthStore } from "@/stores/authStore";
import { socket } from "@/lib/socket";

const ANNOUNCEMENTS_CACHE_TTL_MS = 60 * 1000;

function readAnnouncementsCache(key) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed?.ts &&
      Date.now() - parsed.ts < ANNOUNCEMENTS_CACHE_TTL_MS &&
      Array.isArray(parsed.announcements)
    ) {
      return parsed.announcements;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeAnnouncementsCache(key, announcements) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), announcements }));
  } catch {
    // ignore storage errors
  }
}

function clearAnnouncementsCache(key) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

function AnnouncementsSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Loading announcements">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-xl border border-border bg-card p-4 space-y-2.5">
            <div className="h-3 w-28 rounded bg-muted" />
            <div className="h-7 w-16 rounded bg-muted" />
            <div className="h-2.5 w-32 rounded bg-muted" />
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-border bg-card p-4 flex flex-col sm:flex-row gap-3 justify-between">
        <div className="h-9 w-full sm:w-80 rounded-md bg-muted" />
        <div className="flex gap-2">
          <div className="h-9 w-28 rounded-md bg-muted" />
          <div className="h-9 w-28 rounded-md bg-muted" />
          <div className="h-9 w-28 rounded-md bg-muted" />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {[0, 1, 2, 3].map((card) => (
          <div key={card} className="rounded-xl border border-border bg-card p-5 space-y-3">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-muted" />
                <div className="space-y-1.5">
                  <div className="h-4 w-48 rounded bg-muted" />
                  <div className="h-3 w-36 rounded bg-muted" />
                </div>
              </div>
              <div className="h-5 w-20 rounded-full bg-muted" />
            </div>
            <div className="space-y-2">
              <div className="h-3 w-full rounded bg-muted" />
              <div className="h-3 w-5/6 rounded bg-muted" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const createEmptyForm = () => ({
  title: "",
  message: "",
  targetClass: "",
  priority: "normal",
});

export default function TeacherAnnouncements() {
  const user = useAuthStore((s) => s.user);
  const uid = user?.id || "anon";
  const cacheKey = `GSN_announcements_cache_${uid}`;

  const { modules, fetchModules } = useModuleStore();

  const [announcements, setAnnouncements] = useState(
    () => readAnnouncementsCache(cacheKey) || []
  );
  const [loading, setLoading] = useState(() => !readAnnouncementsCache(cacheKey));
  const [refreshing, setRefreshing] = useState(false);
  const [socketConnected, setSocketConnected] = useState(() => Boolean(socket.connected));

  // Search & filter
  const [search, setSearch] = useState("");
  const [filterTab, setFilterTab] = useState("all"); // "all" | "approved" | "pending" | "mine"

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNotice, setEditingNotice] = useState(null);
  const [form, setForm] = useState(createEmptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const loadAnnouncements = useCallback(
    async ({ silent = false, bustCache = false } = {}) => {
      if (bustCache) clearAnnouncementsCache(cacheKey);
      const cached = !bustCache ? readAnnouncementsCache(cacheKey) : null;
      if (cached) {
        setAnnouncements(cached);
        setLoading(false);
        if (!silent) return;
      }

      if (silent || cached) setRefreshing(true);
      else setLoading(true);

      try {
        const res = await announcementAPI.getAll();
        if (res?.success && Array.isArray(res.announcements)) {
          setAnnouncements(res.announcements);
          writeAnnouncementsCache(cacheKey, res.announcements);
        }
      } catch (err) {
        if (!cached) {
          toast.error(err?.message || "Failed to load announcements.");
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [cacheKey]
  );

  const syncAll = useCallback(
    ({ silent = true, bustCache = true } = {}) => {
      loadAnnouncements({ silent, bustCache });
      fetchModules({ silent, bustCache });
    },
    [loadAnnouncements, fetchModules]
  );

  useEffect(() => {
    loadAnnouncements();
    fetchModules();
  }, [loadAnnouncements, fetchModules]);

  useEffect(() => {
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    const onDbChange = (e) => {
      const type = e?.detail?.type;
      if (type === "announcement_change" || type === "module_change") {
        syncAll({ silent: true, bustCache: true });
      }
    };
    window.addEventListener("GSN_db_change", onDbChange);
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      window.removeEventListener("GSN_db_change", onDbChange);
    };
  }, [syncAll]);

  const isOwnedByMe = useCallback(
    (a) =>
      Boolean(
        (a.senderId && user?.id && a.senderId === user.id) ||
          (a.sender && user?.name && a.sender === user.name)
      ),
    [user?.id, user?.name]
  );

  const kpis = useMemo(() => {
    const total = announcements.length;
    const approved = announcements.filter(
      (a) => String(a.status || "").toLowerCase() === "approved"
    ).length;
    const pending = announcements.filter(
      (a) => String(a.status || "").toLowerCase() === "pending"
    ).length;
    const mine = announcements.filter((a) => isOwnedByMe(a)).length;
    return { total, approved, pending, mine };
  }, [announcements, isOwnedByMe]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return announcements.filter((a) => {
      const body = String(a.message || a.content || "").toLowerCase();
      const author = String(a.sender || a.authorName || a.author || "").toLowerCase();
      const matchesSearch =
        !q ||
        String(a.title || "").toLowerCase().includes(q) ||
        body.includes(q) ||
        author.includes(q) ||
        String(a.targetClass || "").toLowerCase().includes(q);

      const matchesTab =
        filterTab === "all"
          ? true
          : filterTab === "approved"
            ? String(a.status || "").toLowerCase() === "approved"
            : filterTab === "pending"
              ? String(a.status || "").toLowerCase() === "pending"
              : isOwnedByMe(a);

      return matchesSearch && matchesTab;
    });
  }, [announcements, search, filterTab, isOwnedByMe]);

  const openCreateModal = () => {
    setEditingNotice(null);
    setForm(createEmptyForm());
    setModalOpen(true);
  };

  const openEditModal = (ann) => {
    setEditingNotice(ann);
    setForm({
      title: ann.title || "",
      message: ann.message || ann.content || "",
      targetClass: ann.targetClass || "",
      priority: ann.priority || "normal",
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.message.trim()) {
      toast.error("Please enter both a notice title and message.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: form.title.trim(),
        message: form.message.trim(),
        targetClass: form.targetClass || null,
        priority: form.priority,
        campus: user?.campus || "All",
      };

      const res = editingNotice
        ? await announcementAPI.update(editingNotice.id, payload)
        : await announcementAPI.create(payload);

      if (res?.success) {
        toast.success(
          editingNotice
            ? "Notice updated successfully."
            : "Notice submitted (pending Head Teacher approval for school-wide broadcast)."
        );
        setModalOpen(false);
        setEditingNotice(null);
        setForm(createEmptyForm());
        syncAll({ silent: true, bustCache: true });
      } else {
        toast.error(res?.message || "Failed to save announcement.");
      }
    } catch (err) {
      toast.error(err?.message || "Failed to save announcement.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (ann) => {
    if (!window.confirm(`Delete your notice "${ann.title}"?`)) return;
    setDeletingId(ann.id);
    try {
      const res = await announcementAPI.delete(ann.id);
      if (res?.success) {
        toast.success("Notice deleted.");
        syncAll({ silent: true, bustCache: true });
      } else {
        toast.error(res?.message || "Failed to delete notice.");
      }
    } catch (err) {
      toast.error(err?.message || "Failed to delete notice.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              School Announcements &amp; Class Notices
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
            Live bulletins from G.S. Nyagatare administration and staff notices synced in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => syncAll({ silent: true, bustCache: true })}
            disabled={refreshing}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground hover:bg-primary/90 shadow-xs cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Post Notice
          </button>
        </div>
      </div>

      {loading ? (
        <AnnouncementsSkeleton />
      ) : (
        <>
          {/* Live KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Total Bulletins
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-foreground">
                {kpis.total}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                All recorded school notices
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Approved Broadcasts
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {kpis.approved}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                Official verified bulletins
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Pending Approval
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-amber-600 dark:text-amber-400">
                {kpis.pending}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                Awaiting Head Teacher sign-off
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Posted By Me
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-primary">
                {kpis.mine}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                Notices you authored
              </div>
            </div>
          </div>

          {/* Search & Tab Filters */}
          <div className="rounded-xl border border-border bg-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search announcements by title, content, sender, or class..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-8 text-xs text-foreground focus:border-primary focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: "all", label: `All (${kpis.total})` },
                { key: "approved", label: `Approved (${kpis.approved})` },
                { key: "pending", label: `Pending (${kpis.pending})` },
                { key: "mine", label: `My Notices (${kpis.mine})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilterTab(tab.key)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                    filterTab === tab.key
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card p-12 text-center space-y-2">
              <Megaphone className="h-8 w-8 mx-auto text-muted-foreground/60" />
              <p className="text-sm font-semibold text-foreground">
                {announcements.length === 0
                  ? "No announcements published yet"
                  : "No announcements match your search or filter"}
              </p>
              <p className="text-xs text-muted-foreground">
                Click &ldquo;Post Notice&rdquo; to submit a new class or remedial bulletin.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filtered.map((a) => {
                const statusLower = String(a.status || "approved").toLowerCase();
                const mine = isOwnedByMe(a);
                const isDeleting = deletingId === a.id;

                return (
                  <div
                    key={a.id}
                    className={`rounded-xl border border-border bg-card p-5 shadow-xs space-y-3 border-l-4 flex flex-col justify-between ${
                      a.priority === "urgent"
                        ? "border-l-red-500"
                        : statusLower === "pending"
                          ? "border-l-amber-500"
                          : "border-l-secondary"
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <Megaphone className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <h2 className="text-sm font-bold text-foreground">
                              {a.title}
                            </h2>
                            <span className="text-[11px] text-muted-foreground block">
                              Posted by{" "}
                              <strong className="text-foreground">
                                {a.sender || a.authorName || a.author || "Staff Member"}
                              </strong>
                              {a.campus && a.campus !== "All" ? ` • ${a.campus}` : ""}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                              statusLower === "approved"
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                            }`}
                          >
                            {statusLower === "approved" ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <Clock className="h-3 w-3" />
                            )}
                            {statusLower === "approved" ? "Approved" : "Pending"}
                          </span>

                          {a.priority === "urgent" && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2 py-0.5 text-[10px] font-bold text-red-600 dark:text-red-400 uppercase">
                              <AlertCircle className="h-3 w-3" /> Urgent
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                        {a.message || a.content}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 text-[11px] text-muted-foreground">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {a.createdAt
                            ? new Date(a.createdAt).toLocaleDateString()
                            : a.date || ""}
                        </span>
                        {a.targetClass && (
                          <span className="inline-flex items-center gap-1 rounded bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                            <BookOpen className="h-3 w-3" /> {a.targetClass}
                          </span>
                        )}
                      </div>

                      {mine && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(a)}
                            className="inline-flex h-7 items-center gap-1 rounded border border-border bg-background px-2 text-[11px] font-semibold text-foreground hover:bg-muted cursor-pointer"
                          >
                            <Edit2 className="h-3 w-3" /> Edit
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => handleDelete(a)}
                            className="inline-flex h-7 items-center gap-1 rounded border border-red-200 dark:border-red-900/50 bg-background px-2 text-[11px] font-semibold text-red-600 hover:bg-red-500/10 disabled:opacity-60 cursor-pointer"
                          >
                            {isDeleting ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Trash2 className="h-3 w-3" />
                            )}
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Post / Edit Notice Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  {editingNotice ? "Edit My Notice" : "Post Class / Remedial Notice"}
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  Synced across staff dashboards &amp; reviewed by administration.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">
                  Notice Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Senior 1 Mathematics Remedial Clinic"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Target Class (optional)
                  </label>
                  <select
                    value={form.targetClass}
                    onChange={(e) => setForm({ ...form, targetClass: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                  >
                    <option value="">All Classes</option>
                    {modules.map((m) => (
                      <option key={m.id} value={`${m.code} (${m.level})`}>
                        {m.code} &mdash; {m.level}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Priority
                  </label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                  >
                    <option value="normal">Normal</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">
                  Message *
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="Write schedule, room details, or academic notice..."
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground resize-none focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                  className="rounded-md border border-border px-4 py-2 text-xs font-semibold text-muted-foreground cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-60 cursor-pointer"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {submitting
                    ? "Saving..."
                    : editingNotice
                      ? "Save Changes"
                      : "Post Notice"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
