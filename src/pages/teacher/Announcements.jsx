import { useEffect, useState, useCallback } from "react";
import { Megaphone, Calendar, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { announcementAPI } from "@/lib/api";

export default function TeacherAnnouncements() {
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const fetchAnnouncements = useCallback(async () => {
    try {
      const res = await announcementAPI.getAll();
      if (res?.success) {
        setAnnouncements(res.announcements || []);
      }
    } catch (err) {
      toast.error("Failed to load announcements: " + err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnnouncements();
    const onDbChange = (e) => {
      if (e?.detail?.type === "announcement_change") {
        fetchAnnouncements();
      }
    };
    window.addEventListener("GSN_db_change", onDbChange);
    return () => window.removeEventListener("GSN_db_change", onDbChange);
  }, [fetchAnnouncements]);

  const filtered = announcements.filter((a) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      (a.title || "").toLowerCase().includes(q) ||
      (a.content || a.message || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">School Announcements</h1>
          <p className="text-sm text-muted-foreground">
            Official bulletins from G.S. Nyagatare administration and staff notices.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search announcements..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-border bg-card py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-border bg-card p-12 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-12 text-center space-y-2">
          <Megaphone className="h-8 w-8 mx-auto text-muted-foreground/60" />
          <p className="text-sm font-semibold text-foreground">No announcements available</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((a) => (
            <div key={a.id} className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-3 border-l-4 border-l-secondary">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Megaphone className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-foreground">{a.title}</h2>
                    <span className="text-[11px] text-muted-foreground">
                      Posted by {a.authorName || a.author || "Head Teacher"}
                    </span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-[10px] font-semibold text-muted-foreground shrink-0">
                  <Calendar className="h-3 w-3" />
                  {a.createdAt ? new Date(a.createdAt).toLocaleDateString() : a.date || "Recent"}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                {a.content || a.message}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
